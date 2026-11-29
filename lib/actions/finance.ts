"use server";

import { revalidatePath } from "next/cache";

import { can, PERMISSION } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";
import { addMonths } from "@/lib/utils/finance";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Gravação do Financeiro da Primo Invest (Etapa 4). O banco aplica as
 * regras (permissão finance.write, categoria do mesmo tipo, baixa completa,
 * nada apagado, baixado/cancelado imutável); aqui só traduzimos os erros.
 */
async function guard() {
  const m = await requireActiveMembership();
  if (!can(m.permissions, PERMISSION.financeWrite)) {
    throw new Error("Seu perfil não pode lançar no financeiro.");
  }
  return m;
}

function friendly(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === "P0001") return error.message;
  if (error.code === "42501") return "Seu perfil não tem permissão para esta ação no financeiro.";
  if (error.code === "23505") return "Já existe um registro com esse nome.";
  if (error.message.includes("finance_entries_settlement_check")) return "Para dar baixa, informe a conta, a data e o valor.";
  if (error.message.includes("finance_entries_cancel_check")) return "Informe o motivo do cancelamento (pelo menos 10 caracteres).";
  return fallback;
}

function revalidateFinance() {
  revalidatePath("/financeiro", "layout");
  revalidatePath("/dashboard");
}

async function run(fn: () => Promise<Result>): Promise<Result> {
  try {
    return await fn();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Não foi possível concluir." };
  }
}

// ── Contas ──────────────────────────────────────────────────────────
export async function saveFinanceAccount(input: {
  id?: string;
  name: string;
  kind: "bank" | "cash" | "investment";
  bankName: string;
  openingBalance: number;
  openingDate: string;
  isActive: boolean;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!Number.isFinite(input.openingBalance)) return { ok: false, error: "Saldo inicial inválido." };
    const supabase = await createClient();
    const row = {
      name: input.name.trim(),
      kind: input.kind,
      bank_name: input.bankName.trim() || null,
      opening_balance: input.openingBalance,
      opening_date: input.openingDate,
      is_active: input.isActive,
    };
    const { error } = input.id
      ? await supabase.from("finance_accounts").update(row).eq("id", input.id).eq("organization_id", organizationId)
      : await supabase.from("finance_accounts").insert({ ...row, organization_id: organizationId });
    if (error) return { ok: false, error: friendly(error, "Não foi possível salvar a conta.") };
    revalidateFinance();
    return { ok: true };
  });
}

// ── Categorias ──────────────────────────────────────────────────────
export async function saveFinanceCategory(input: { id?: string; kind: "income" | "expense"; name: string; isActive: boolean }): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const { error } = input.id
      ? await supabase
          .from("finance_categories")
          .update({ name: input.name.trim(), is_active: input.isActive })
          .eq("id", input.id)
          .eq("organization_id", organizationId)
      : await supabase.from("finance_categories").insert({ organization_id: organizationId, kind: input.kind, name: input.name.trim() });
    if (error) return { ok: false, error: friendly(error, "Não foi possível salvar a categoria.") };
    revalidateFinance();
    return { ok: true };
  });
}

// ── Lançamentos ─────────────────────────────────────────────────────
export type NewEntryInput = {
  kind: "income" | "expense";
  description: string;
  categoryId: string;
  accountId: string | null;
  amount: number;
  dueDate: string;
  counterparty: string;
  notes: string;
  /** Repetir mensalmente: total de parcelas (1 = não repete). */
  repeatMonths: number;
  /** Já pago/recebido: dá baixa na criação (só o primeiro, se repetir). */
  settledNow: boolean;
  settledOn: string | null;
};

export async function createFinanceEntries(input: NewEntryInput): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!(input.amount > 0)) return { ok: false, error: "Informe um valor maior que zero." };
    const repeat = Math.min(Math.max(Math.trunc(input.repeatMonths || 1), 1), 36);
    if (input.settledNow && (!input.accountId || !input.settledOn)) {
      return { ok: false, error: "Para lançar já pago, escolha a conta e a data do pagamento." };
    }
    const group = repeat > 1 ? crypto.randomUUID() : null;
    const rows = Array.from({ length: repeat }, (_, i) => {
      const settle = input.settledNow && i === 0;
      return {
        organization_id: organizationId,
        kind: input.kind,
        description: repeat > 1 ? `${input.description.trim()} (${i + 1}/${repeat})` : input.description.trim(),
        category_id: input.categoryId,
        account_id: input.accountId,
        amount: input.amount,
        due_date: addMonths(input.dueDate, i),
        counterparty: input.counterparty.trim() || null,
        notes: input.notes.trim() || null,
        recurrence_group_id: group,
        recurrence_index: group ? i + 1 : null,
        status: settle ? "settled" : "planned",
        settled_on: settle ? input.settledOn : null,
        settled_amount: settle ? input.amount : null,
      };
    });
    const supabase = await createClient();
    // Um único insert: ou entram todas as repetições, ou nenhuma.
    const { error } = await supabase.from("finance_entries").insert(rows);
    if (error) return { ok: false, error: friendly(error, "Não foi possível lançar.") };
    revalidateFinance();
    return { ok: true };
  });
}

export async function updateFinanceEntry(input: {
  id: string;
  description: string;
  categoryId: string;
  accountId: string | null;
  amount: number;
  dueDate: string;
  counterparty: string;
  notes: string;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!(input.amount > 0)) return { ok: false, error: "Informe um valor maior que zero." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("finance_entries")
      .update({
        description: input.description.trim(),
        category_id: input.categoryId,
        account_id: input.accountId,
        amount: input.amount,
        due_date: input.dueDate,
        counterparty: input.counterparty.trim() || null,
        notes: input.notes.trim() || null,
      })
      .eq("id", input.id)
      .eq("organization_id", organizationId)
      .eq("status", "planned")
      .select("id");
    if (error) return { ok: false, error: friendly(error, "Não foi possível salvar o lançamento.") };
    if (!data?.length) return { ok: false, error: "Só lançamento em aberto pode ser editado. Baixado: cancele com motivo (estorno) e lance de novo." };
    revalidateFinance();
    return { ok: true };
  });
}

export async function settleFinanceEntry(input: { id: string; settledOn: string; amount: number; accountId: string }): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!(input.amount > 0)) return { ok: false, error: "Informe o valor pago ou recebido." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("finance_entries")
      .update({ status: "settled", settled_on: input.settledOn, settled_amount: input.amount, account_id: input.accountId })
      .eq("id", input.id)
      .eq("organization_id", organizationId)
      .eq("status", "planned")
      .select("id");
    if (error) return { ok: false, error: friendly(error, "Não foi possível dar baixa.") };
    if (!data?.length) return { ok: false, error: "Este lançamento não está mais em aberto." };
    revalidateFinance();
    return { ok: true };
  });
}

export async function cancelFinanceEntry(input: { id: string; reason: string }): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (input.reason.trim().length < 10) return { ok: false, error: "Informe o motivo (pelo menos 10 caracteres)." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("finance_entries")
      .update({ status: "cancelled", cancel_reason: input.reason.trim() })
      .eq("id", input.id)
      .eq("organization_id", organizationId)
      .neq("status", "cancelled")
      .select("id");
    if (error) return { ok: false, error: friendly(error, "Não foi possível cancelar.") };
    if (!data?.length) return { ok: false, error: "Este lançamento já está cancelado." };
    revalidateFinance();
    return { ok: true };
  });
}

/** Comprovante: o arquivo já foi enviado ao Cofre (pasta <org>/financeiro/); aqui só liga ao lançamento. */
export async function attachFinanceReceipt(input: {
  entryId: string;
  name: string;
  storagePath: string;
  fileSize: number;
  mimeType: string;
}): Promise<Result> {
  return run(async () => {
    const { organizationId, userId } = await guard();
    if (!input.storagePath.startsWith(`${organizationId}/financeiro/`)) return { ok: false, error: "Arquivo em local inválido." };
    const supabase = await createClient();
    const { data: doc, error } = await supabase
      .from("documents")
      .insert({
        organization_id: organizationId,
        uploaded_by: userId,
        name: input.name,
        document_type: input.mimeType || "outro",
        storage_path: input.storagePath,
        category: "financeiro_instituicao",
        status: "active",
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: friendly(error, "Não foi possível guardar o comprovante.") };
    const { error: vErr } = await supabase.from("document_versions").insert({
      document_id: doc.id,
      version_number: 1,
      storage_path: input.storagePath,
      file_size: input.fileSize,
      mime_type: input.mimeType,
      uploaded_by: userId,
    });
    if (vErr) return { ok: false, error: friendly(vErr, "Não foi possível guardar o comprovante.") };
    const { error: lErr } = await supabase
      .from("finance_entries")
      .update({ document_id: doc.id })
      .eq("id", input.entryId)
      .eq("organization_id", organizationId);
    if (lErr) return { ok: false, error: "O comprovante foi guardado, mas não pôde ser ligado a um lançamento já baixado ou cancelado." };
    revalidateFinance();
    return { ok: true };
  });
}
