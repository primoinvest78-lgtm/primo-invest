import { can, PERMISSION } from "@/lib/auth/permissions";
import { getCreditLetterPortfolio, getTeamDirectory, type CreditLetter } from "@/lib/data/credit-letters";
import { createClient } from "@/lib/supabase/server";
import { auditContractId, auditDiff, CREDIT_LETTER_AUDIT_TABLES, type AuditChange } from "@/lib/utils/credit-letter-history";

/**
 * Histórico e Auditoria (especificação §7 item 11 e §13).
 *  - Histórico: eventos narrativos das cartas (consortium_events — só inclusão).
 *  - Auditoria: registro automático de cada criação/alteração/exclusão nas tabelas
 *    do módulo (audit_logs, gravado por gatilho no banco). A leitura da auditoria
 *    é restrita pelo banco a administrador, gestor e compliance.
 */

export type HistoryEvent = { id: string; contractId: string; eventType: string; eventDate: string; description: string | null; createdAt: string };
export type AuditRow = {
  id: string;
  createdAt: string;
  action: string;
  table: string;
  tableLabel: string;
  contractId: string | null;
  userName: string;
  changes: AuditChange[];
};

/** Registros do módulo que não pertencem a uma carta específica. */
const GENERAL_TABLES = new Set(["consortium_administrators", "client_portal_access"]);

export async function getCreditLetterHistory(
  organizationId: string,
  permissions: readonly string[],
  contractId: string | null,
): Promise<{ letters: CreditLetter[]; events: HistoryEvent[]; audit: AuditRow[] | null }> {
  const supabase = await createClient();
  const [{ letters }, team] = await Promise.all([getCreditLetterPortfolio(organizationId), getTeamDirectory(organizationId)]);
  const ids = contractId ? [contractId] : letters.map((l) => l.id);

  const eventsQuery = ids.length
    ? supabase
        .from("consortium_events")
        .select("id, consortium_contract_id, event_type, event_date, description, created_at")
        .in("consortium_contract_id", ids)
        .order("created_at", { ascending: false })
        .limit(200)
    : null;

  let auditQuery = null;
  if (can(permissions, PERMISSION.auditRead)) {
    let q = supabase
      .from("audit_logs")
      .select("id, user_id, action, table_name, record_id, old_data, new_data, created_at")
      .eq("organization_id", organizationId)
      .in("table_name", Object.keys(CREDIT_LETTER_AUDIT_TABLES))
      .order("created_at", { ascending: false })
      .limit(contractId ? 300 : 150);
    if (contractId) {
      q = q.or(
        [
          `record_id.eq.${contractId}`,
          `new_data->>contract_id.eq.${contractId}`,
          `old_data->>contract_id.eq.${contractId}`,
          `new_data->>consortium_contract_id.eq.${contractId}`,
          `old_data->>consortium_contract_id.eq.${contractId}`,
        ].join(","),
      );
    }
    auditQuery = q;
  }

  const [eventsRes, auditRes] = await Promise.all([eventsQuery, auditQuery]);
  if (eventsRes?.error) throw eventsRes.error;
  if (auditRes?.error) throw auditRes.error;

  const events: HistoryEvent[] = ((eventsRes?.data ?? []) as { id: string; consortium_contract_id: string; event_type: string; event_date: string; description: string | null; created_at: string }[]).map((e) => ({
    id: e.id, contractId: e.consortium_contract_id, eventType: e.event_type, eventDate: e.event_date, description: e.description, createdAt: e.created_at,
  }));

  const nameById = new Map(team.map((t) => [t.id, t.fullName]));
  const letterIds = new Set(letters.map((l) => l.id));
  type Raw = { id: string; user_id: string | null; action: string; table_name: string; record_id: string | null; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; created_at: string };
  const audit: AuditRow[] | null = auditRes
    ? ((auditRes.data ?? []) as Raw[])
        .map((r) => ({
          id: r.id,
          createdAt: r.created_at,
          action: r.action,
          table: r.table_name,
          tableLabel: CREDIT_LETTER_AUDIT_TABLES[r.table_name] ?? r.table_name,
          contractId: auditContractId(r.table_name, r.record_id, r.old_data, r.new_data),
          userName: r.user_id ? nameById.get(r.user_id) ?? "Pessoa fora da equipe atual" : "Sistema",
          changes: auditDiff(r.old_data, r.new_data),
        }))
        // Sem carta escolhida, mostra o que é de cartas da carteira (ou de cadastro geral do módulo).
        .filter((r) => contractId || (r.contractId ? letterIds.has(r.contractId) : GENERAL_TABLES.has(r.table)))
    : null;

  return { letters, events, audit };
}
