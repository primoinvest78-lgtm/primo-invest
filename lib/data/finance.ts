import { createClient } from "@/lib/supabase/server";
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceCostCenter,
  FinanceEntry,
  FinanceMovement,
  FinanceNature,
  PaymentMethod,
} from "@/lib/utils/finance";

/**
 * Leitura da Gestão Financeira da Primo Invest. As regras de acesso do banco
 * (finance.read) já filtram: quem não tem a permissão recebe listas vazias.
 *
 * Os relacionamentos usam o nome da chave (!finance_..._fkey) de propósito:
 * finance_movements liga contas e lançamentos, e sem o nome o PostgREST
 * pode achar dois caminhos entre as mesmas tabelas.
 */

export async function getFinanceAccounts(organizationId: string): Promise<FinanceAccount[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_accounts")
    .select("id, name, kind, bank_name, opening_balance, opening_date, is_active, is_sample")
    .eq("organization_id", organizationId)
    .order("name");
  if (error) throw error;
  return (data ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    kind: a.kind,
    bankName: a.bank_name,
    openingBalance: Number(a.opening_balance),
    openingDate: a.opening_date,
    isActive: a.is_active,
    isSample: Boolean(a.is_sample),
  }));
}

export async function getFinanceCategories(organizationId: string): Promise<FinanceCategory[]> {
  const supabase = await createClient();
  const query = (cols: string) =>
    supabase.from("finance_categories").select(cols).eq("organization_id", organizationId).order("sort_order").order("name");
  // Orçamento mensal (coluna nova). Se o comando do banco ainda não rodou, lê sem ela.
  let res = await query("id, kind, name, is_active, suggested, default_nature, monthly_budget");
  if (res.error && res.error.code === "42703") res = await query("id, kind, name, is_active, suggested, default_nature");
  const { data, error } = res;
  if (error) throw error;
  type Row = { id: string; kind: "income" | "expense"; name: string; is_active: boolean; suggested: boolean; default_nature: string | null; monthly_budget?: number | string | null };
  return ((data ?? []) as unknown as Row[]).map((c) => ({
    id: c.id,
    kind: c.kind,
    name: c.name,
    isActive: c.is_active,
    suggested: c.suggested,
    defaultNature: (c.default_nature ?? null) as FinanceNature | null,
    monthlyBudget: c.monthly_budget === null || c.monthly_budget === undefined ? null : Number(c.monthly_budget),
  }));
}

export async function getFinanceCostCenters(organizationId: string): Promise<FinanceCostCenter[]> {
  const supabase = await createClient();
  const query = (cols: string) => supabase.from("finance_cost_centers").select(cols).eq("organization_id", organizationId).order("sort_order").order("name");
  // Orçamento por área (coluna nova). Sem o comando do banco, lê sem ela.
  let res = await query("id, name, is_active, suggested, monthly_budget");
  if (res.error && res.error.code === "42703") res = await query("id, name, is_active, suggested");
  if (res.error) throw res.error;
  type Row = { id: string; name: string; is_active: boolean; suggested: boolean; monthly_budget?: number | string | null };
  return ((res.data ?? []) as unknown as Row[]).map((c) => ({
    id: c.id,
    name: c.name,
    isActive: c.is_active,
    suggested: c.suggested,
    monthlyBudget: c.monthly_budget === null || c.monthly_budget === undefined ? null : Number(c.monthly_budget),
  }));
}

export type FinanceSettings = { operationCommissionPct: number; operationCommissionDays: number; operationIncomeCategoryId: string | null };

/** Configuração da receita das operações. Sem a tabela (comando não rodou), volta null. */
export async function getFinanceSettings(organizationId: string): Promise<FinanceSettings | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_settings")
    .select("operation_commission_pct, operation_commission_days, operation_income_category_id")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) return null;
  return {
    operationCommissionPct: data ? Number(data.operation_commission_pct) : 0,
    operationCommissionDays: data ? Number(data.operation_commission_days) : 30,
    operationIncomeCategoryId: data?.operation_income_category_id ?? null,
  };
}

/** Quantas operações de carta ainda não têm a receita da Primo Invest. */
export async function countOperationsWithoutIncome(organizationId: string): Promise<number> {
  const supabase = await createClient();
  const [{ data: contracts }, { data: done }] = await Promise.all([
    supabase.from("consortium_contracts").select("id").eq("organization_id", organizationId).not("status", "in", "(proposal,cancelled)").gt("credit_amount", 0),
    supabase.from("finance_entries").select("contract_id").eq("organization_id", organizationId).eq("origin", "operacao").neq("status", "cancelled"),
  ]);
  const has = new Set(((done ?? []) as { contract_id: string | null }[]).map((d) => d.contract_id));
  return ((contracts ?? []) as { id: string }[]).filter((c) => !has.has(c.id)).length;
}

type RawEntry = {
  id: string;
  kind: "income" | "expense";
  description: string;
  category_id: string;
  account_id: string | null;
  amount: number | string;
  due_date: string;
  competence_date: string | null;
  nature: FinanceNature | null;
  payment_method: PaymentMethod | null;
  status: "planned" | "settled" | "cancelled";
  settled_on: string | null;
  settled_amount: number | string | null;
  counterparty: string | null;
  client_id: string | null;
  contract_id: string | null;
  document_id: string | null;
  recurrence_group_id: string | null;
  recurrence_index: number | null;
  notes: string | null;
  cancel_reason: string | null;
  created_at: string;
  is_sample: boolean | null;
  created_by: string | null;
  origin?: "operacao" | null;
  category: { name: string } | null;
  account: { name: string } | null;
  allocations: { cost_center_id: string; share: number | string }[] | null;
};

type RawMovement = {
  id: string;
  kind: "payment" | "transfer";
  entry_id: string | null;
  transfer_group_id: string | null;
  account_id: string;
  direction: "in" | "out";
  amount: number | string;
  moved_on: string;
  settles_entry: boolean;
  method: PaymentMethod | null;
  status: "active" | "reversed";
  reverse_reason: string | null;
  document_id: string | null;
  notes: string | null;
  created_at: string;
  account: { name: string } | null;
};

async function fetchEntries(organizationId: string): Promise<RawEntry[]> {
  const supabase = await createClient();
  const cols = (withOrigin: boolean) =>
    `${withOrigin ? "origin, " : ""}id, kind, description, category_id, account_id, amount, due_date, competence_date, nature, payment_method,
       status, settled_on, settled_amount, counterparty, client_id, contract_id, document_id, recurrence_group_id,
       recurrence_index, notes, cancel_reason, created_at, is_sample, created_by,
       category:finance_categories!finance_entries_category_id_fkey(name),
       account:finance_accounts!finance_entries_account_id_fkey(name),
       allocations:finance_entry_allocations!finance_entry_allocations_entry_id_fkey(cost_center_id, share)`;
  const run = (withOrigin: boolean) =>
    supabase.from("finance_entries").select(cols(withOrigin)).eq("organization_id", organizationId).order("due_date", { ascending: false }).limit(5000);
  // Coluna "origin" (receita das operações). Sem o comando do banco, lê sem ela.
  let res = await run(true);
  if (res.error && res.error.code === "42703") res = await run(false);
  if (res.error) throw res.error;
  return (res.data ?? []) as unknown as RawEntry[];
}

async function fetchMovements(organizationId: string): Promise<RawMovement[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_movements")
    .select(
      `id, kind, entry_id, transfer_group_id, account_id, direction, amount, moved_on, settles_entry, method, status,
       reverse_reason, document_id, notes, created_at,
       account:finance_accounts!finance_movements_account_id_fkey(name)`,
    )
    .eq("organization_id", organizationId)
    .order("moved_on", { ascending: false })
    .limit(10000);
  if (error) throw error;
  return (data ?? []) as unknown as RawMovement[];
}

/** Lançamentos e movimentações lidos juntos (o "já pago" vem das movimentações). */
export async function getFinanceLedger(organizationId: string): Promise<{ entries: FinanceEntry[]; movements: FinanceMovement[] }> {
  const [rawEntries, rawMovements] = await Promise.all([fetchEntries(organizationId), fetchMovements(organizationId)]);

  // Responsável: nome de quem lançou.
  const creatorIds = [...new Set(rawEntries.map((e) => e.created_by).filter((x): x is string => Boolean(x)))];
  const creatorName = new Map<string, string>();
  if (creatorIds.length) {
    const supabase = await createClient();
    const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", creatorIds);
    for (const p of (people ?? []) as { id: string; full_name: string | null }[]) if (p.full_name) creatorName.set(p.id, p.full_name);
  }

  const paid = new Map<string, number>();
  for (const m of rawMovements) {
    if (m.status === "active" && m.kind === "payment" && m.entry_id) {
      paid.set(m.entry_id, (paid.get(m.entry_id) ?? 0) + Number(m.amount));
    }
  }

  const entries: FinanceEntry[] = rawEntries.map((e) => ({
    id: e.id,
    kind: e.kind,
    description: e.description,
    categoryId: e.category_id,
    categoryName: e.category?.name ?? "Sem categoria",
    accountId: e.account_id,
    accountName: e.account?.name ?? null,
    amount: Number(e.amount),
    dueDate: e.due_date,
    competenceDate: e.competence_date ?? e.due_date,
    nature: e.nature ?? null,
    paymentMethod: e.payment_method ?? null,
    status: e.status,
    settledOn: e.settled_on,
    settledAmount: e.settled_amount === null ? null : Number(e.settled_amount),
    paidAmount: Math.round((paid.get(e.id) ?? 0) * 100) / 100,
    counterparty: e.counterparty,
    clientId: e.client_id,
    contractId: e.contract_id,
    documentId: e.document_id,
    recurrenceGroupId: e.recurrence_group_id,
    recurrenceIndex: e.recurrence_index,
    allocations: (e.allocations ?? []).map((a) => ({ costCenterId: a.cost_center_id, share: Number(a.share) })),
    notes: e.notes,
    cancelReason: e.cancel_reason,
    createdAt: e.created_at,
    isSample: Boolean(e.is_sample),
    createdByName: e.created_by ? creatorName.get(e.created_by) ?? null : null,
    origin: e.origin ?? null,
  }));

  const byId = new Map(entries.map((e) => [e.id, e]));
  const movements: FinanceMovement[] = rawMovements.map((m) => {
    const entry = m.entry_id ? byId.get(m.entry_id) : undefined;
    return {
      id: m.id,
      kind: m.kind,
      entryId: m.entry_id,
      transferGroupId: m.transfer_group_id,
      accountId: m.account_id,
      accountName: m.account?.name ?? "Conta",
      direction: m.direction,
      amount: Number(m.amount),
      movedOn: m.moved_on,
      settlesEntry: m.settles_entry,
      method: m.method ?? null,
      status: m.status,
      reverseReason: m.reverse_reason,
      documentId: m.document_id,
      notes: m.notes,
      createdAt: m.created_at,
      entryKind: entry?.kind ?? null,
      description: entry?.description ?? (m.kind === "transfer" ? "Transferência entre contas" : "Lançamento"),
      categoryId: entry?.categoryId ?? null,
      categoryName: entry?.categoryName ?? null,
      nature: entry?.nature ?? null,
    };
  });

  return { entries, movements };
}

export async function getFinanceData(organizationId: string) {
  const [accounts, categories, costCenters, ledger] = await Promise.all([
    getFinanceAccounts(organizationId),
    getFinanceCategories(organizationId),
    getFinanceCostCenters(organizationId),
    getFinanceLedger(organizationId),
  ]);
  return { accounts, categories, costCenters, entries: ledger.entries, movements: ledger.movements };
}

export type FinanceClosure = {
  month: string; // "AAAA-MM"
  status: "closed" | "reopened";
  snapshot: Record<string, number | string>;
  pendingCount: number;
  closedAt: string;
  closedByName: string | null;
  reopenedAt: string | null;
  reopenedByName: string | null;
  reopenReason: string | null;
};

/** Fechamentos de mês (Etapa A1). Sem a tabela ainda (SQL não aplicado), volta vazio. */
export async function getFinanceClosures(organizationId: string): Promise<FinanceClosure[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_period_closures")
    .select("month, status, snapshot, pending_count, closed_at, closed_by, reopened_at, reopened_by, reopen_reason")
    .eq("organization_id", organizationId)
    .order("month", { ascending: false });
  if (error) {
    console.error("[fechamento] leitura falhou:", error.code, error.message);
    return [];
  }
  const rows = (data ?? []) as {
    month: string; status: "closed" | "reopened"; snapshot: Record<string, number | string> | null; pending_count: number;
    closed_at: string; closed_by: string | null; reopened_at: string | null; reopened_by: string | null; reopen_reason: string | null;
  }[];
  const ids = [...new Set(rows.flatMap((r) => [r.closed_by, r.reopened_by]).filter((x): x is string => Boolean(x)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", ids);
    for (const p of (people ?? []) as { id: string; full_name: string | null }[]) if (p.full_name) names.set(p.id, p.full_name);
  }
  return rows.map((r) => ({
    month: r.month.slice(0, 7),
    status: r.status,
    snapshot: r.snapshot ?? {},
    pendingCount: r.pending_count,
    closedAt: r.closed_at,
    closedByName: r.closed_by ? names.get(r.closed_by) ?? null : null,
    reopenedAt: r.reopened_at,
    reopenedByName: r.reopened_by ? names.get(r.reopened_by) ?? null : null,
    reopenReason: r.reopen_reason,
  }));
}

export type OperationOption = { id: string; label: string; clientId: string | null };

/** Operações de carta (para ligar um lançamento a uma operação). */
export async function getOperationOptions(organizationId: string): Promise<OperationOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("consortium_contracts")
    .select("id, group_number, quota_number, client_id, status")
    .eq("organization_id", organizationId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return [];
  const rows = (data ?? []) as { id: string; group_number: string | null; quota_number: string | null; client_id: string | null }[];
  const ids = [...new Set(rows.map((r) => r.client_id).filter((x): x is string => Boolean(x)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: cs } = await supabase.from("clients").select("id, full_name").in("id", ids);
    for (const c of (cs ?? []) as { id: string; full_name: string }[]) names.set(c.id, c.full_name);
  }
  return rows.map((r) => ({
    id: r.id,
    label: `Grupo ${r.group_number ?? "?"}, cota ${r.quota_number ?? "?"}${r.client_id && names.get(r.client_id) ? ` — ${names.get(r.client_id)}` : ""}`,
    clientId: r.client_id,
  }));
}
