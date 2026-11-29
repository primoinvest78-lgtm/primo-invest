import { getTeamDirectory, type TeamMember } from "@/lib/data/credit-letters";
import { getFinanceAccounts } from "@/lib/data/finance";
import { createClient } from "@/lib/supabase/server";
import type { Commission, CommissionRule } from "@/lib/utils/commissions";
import type { FinanceAccount } from "@/lib/utils/finance";

/**
 * Leitura das Comissões da equipe (Etapa 4c). O banco (finance.read) já
 * filtra: sem a permissão, as listas vêm vazias. Operações e clientes são
 * lidos à parte (comissão não tem chave estrangeira para a operação).
 */

type RawRule = {
  id: string; name: string; member_user_id: string | null; member_role: CommissionRule["memberRole"];
  operation_type: CommissionRule["operationType"]; calc_type: CommissionRule["calcType"]; percent: number | string | null;
  fixed_amount: number | string | null; valid_from: string; valid_until: string | null; is_active: boolean; notes: string | null;
};

type RawCommission = {
  id: string; contract_id: string; member_user_id: string; rule_id: string; reference_date: string;
  base_amount: number | string; calc_type: Commission["calcType"]; percent: number | string | null; amount: number | string;
  status: Commission["status"]; finance_entry_id: string | null; cancel_reason: string | null;
  rule: { name: string } | null;
  entry: { status: Commission["entryStatus"]; due_date: string; settled_on: string | null } | null;
};

export type CommissionContract = { id: string; label: string; clientName: string; creditAmount: number; responsibleId: string | null };

export type CommissionData = {
  rules: CommissionRule[];
  commissions: Commission[];
  team: TeamMember[];
  accounts: FinanceAccount[];
  /** Operações com responsável e sem comissão válida (o que "Calcular" vai olhar). */
  waiting: CommissionContract[];
  /** Operações sem responsável (não geram comissão). */
  withoutResponsible: number;
};

const num = (v: number | string | null) => (v === null ? null : Number(v));

export async function getCommissionData(organizationId: string): Promise<CommissionData> {
  const supabase = await createClient();
  const [rulesRes, comRes, contractsRes, team, accounts] = await Promise.all([
    supabase
      .from("commission_rules")
      .select("id, name, member_user_id, member_role, operation_type, calc_type, percent, fixed_amount, valid_from, valid_until, is_active, notes")
      .eq("organization_id", organizationId)
      .order("is_active", { ascending: false })
      .order("valid_from", { ascending: false }),
    supabase
      .from("commissions")
      .select(
        `id, contract_id, member_user_id, rule_id, reference_date, base_amount, calc_type, percent, amount, status,
         finance_entry_id, cancel_reason, rule:commission_rules(name), entry:finance_entries(status, due_date, settled_on)`,
      )
      .eq("organization_id", organizationId)
      .order("reference_date", { ascending: false })
      .limit(2000),
    supabase
      .from("consortium_contracts")
      .select("id, client_id, group_number, quota_number, credit_amount, responsible_id, status")
      .eq("organization_id", organizationId),
    getTeamDirectory(organizationId),
    getFinanceAccounts(organizationId),
  ]);
  if (rulesRes.error) throw rulesRes.error;
  if (comRes.error) throw comRes.error;
  if (contractsRes.error) throw contractsRes.error;

  const contracts = (contractsRes.data ?? []) as {
    id: string; client_id: string; group_number: string | null; quota_number: string | null;
    credit_amount: number | string | null; responsible_id: string | null; status: string;
  }[];
  const clientIds = [...new Set(contracts.map((c) => c.client_id))];
  const clientsRes = clientIds.length
    ? await supabase.from("clients").select("id, full_name").in("id", clientIds)
    : { data: [], error: null };
  if (clientsRes.error) throw clientsRes.error;
  const clientName = new Map(((clientsRes.data ?? []) as { id: string; full_name: string }[]).map((c) => [c.id, c.full_name]));
  const names = Object.fromEntries(team.map((t) => [t.id, t.fullName]));
  const contractInfo = new Map(
    contracts.map((c) => [c.id, { label: `Grupo ${c.group_number ?? "?"} · cota ${c.quota_number ?? "?"}`, clientName: clientName.get(c.client_id) ?? "Cliente" }]),
  );

  const commissions: Commission[] = ((comRes.data ?? []) as unknown as RawCommission[]).map((c) => ({
    id: c.id,
    contractId: c.contract_id,
    contractLabel: contractInfo.get(c.contract_id)?.label ?? "Operação",
    clientName: contractInfo.get(c.contract_id)?.clientName ?? "—",
    memberUserId: c.member_user_id,
    memberName: names[c.member_user_id] || "Membro da equipe",
    ruleId: c.rule_id,
    ruleName: c.rule?.name ?? "Regra",
    referenceDate: c.reference_date,
    baseAmount: Number(c.base_amount),
    calcType: c.calc_type,
    percent: num(c.percent),
    amount: Number(c.amount),
    status: c.status,
    financeEntryId: c.finance_entry_id,
    entryStatus: c.entry?.status ?? null,
    entryDueDate: c.entry?.due_date ?? null,
    entrySettledOn: c.entry?.settled_on ?? null,
    cancelReason: c.cancel_reason,
  }));

  const valid = new Set(commissions.filter((c) => c.status !== "cancelled").map((c) => `${c.contractId}:${c.memberUserId}`));
  const eligible = contracts.filter((c) => !["proposal", "cancelled"].includes(c.status));
  const waiting = eligible
    .filter((c) => c.responsible_id && !valid.has(`${c.id}:${c.responsible_id}`))
    .map((c) => ({
      id: c.id,
      label: contractInfo.get(c.id)!.label,
      clientName: contractInfo.get(c.id)!.clientName,
      creditAmount: Number(c.credit_amount ?? 0),
      responsibleId: c.responsible_id,
    }));

  return {
    rules: ((rulesRes.data ?? []) as RawRule[]).map((r) => ({
      id: r.id,
      name: r.name,
      memberUserId: r.member_user_id,
      memberRole: r.member_role,
      operationType: r.operation_type,
      calcType: r.calc_type,
      percent: num(r.percent),
      fixedAmount: num(r.fixed_amount),
      validFrom: r.valid_from,
      validUntil: r.valid_until,
      isActive: r.is_active,
      notes: r.notes,
    })),
    commissions,
    team,
    accounts,
    waiting,
    withoutResponsible: eligible.filter((c) => !c.responsible_id).length,
  };
}
