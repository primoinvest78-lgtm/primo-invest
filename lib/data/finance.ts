import { createClient } from "@/lib/supabase/server";
import type { FinanceAccount, FinanceCategory, FinanceEntry } from "@/lib/utils/finance";

/**
 * Leitura do Financeiro da Primo Invest (Etapa 4). As regras de acesso do
 * banco (finance.read) já filtram: quem não tem a permissão recebe listas
 * vazias.
 */

export async function getFinanceAccounts(organizationId: string): Promise<FinanceAccount[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_accounts")
    .select("id, name, kind, bank_name, opening_balance, opening_date, is_active")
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
  }));
}

export async function getFinanceCategories(organizationId: string): Promise<FinanceCategory[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_categories")
    .select("id, kind, name, is_active, suggested")
    .eq("organization_id", organizationId)
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return (data ?? []).map((c) => ({ id: c.id, kind: c.kind, name: c.name, isActive: c.is_active, suggested: c.suggested }));
}

type RawEntry = {
  id: string;
  kind: "income" | "expense";
  description: string;
  category_id: string;
  account_id: string | null;
  amount: number | string;
  due_date: string;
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
  category: { name: string } | null;
  account: { name: string } | null;
};

export async function getFinanceEntries(organizationId: string): Promise<FinanceEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_entries")
    .select(
      `id, kind, description, category_id, account_id, amount, due_date, status, settled_on, settled_amount,
       counterparty, client_id, contract_id, document_id, recurrence_group_id, recurrence_index, notes,
       cancel_reason, created_at,
       category:finance_categories(name), account:finance_accounts(name)`,
    )
    .eq("organization_id", organizationId)
    .order("due_date", { ascending: false })
    .limit(5000);
  if (error) throw error;
  return ((data ?? []) as unknown as RawEntry[]).map((e) => ({
    id: e.id,
    kind: e.kind,
    description: e.description,
    categoryId: e.category_id,
    categoryName: e.category?.name ?? "Sem categoria",
    accountId: e.account_id,
    accountName: e.account?.name ?? null,
    amount: Number(e.amount),
    dueDate: e.due_date,
    status: e.status,
    settledOn: e.settled_on,
    settledAmount: e.settled_amount === null ? null : Number(e.settled_amount),
    counterparty: e.counterparty,
    clientId: e.client_id,
    contractId: e.contract_id,
    documentId: e.document_id,
    recurrenceGroupId: e.recurrence_group_id,
    recurrenceIndex: e.recurrence_index,
    notes: e.notes,
    cancelReason: e.cancel_reason,
    createdAt: e.created_at,
  }));
}

export async function getFinanceData(organizationId: string) {
  const [accounts, categories, entries] = await Promise.all([
    getFinanceAccounts(organizationId),
    getFinanceCategories(organizationId),
    getFinanceEntries(organizationId),
  ]);
  return { accounts, categories, entries };
}
