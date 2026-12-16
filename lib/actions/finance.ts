"use server";

import { revalidatePath } from "next/cache";

import { can, PERMISSION } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expectRows, unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";
import {
  repeatDate,
  type RepeatEvery,
  closingChecklist,
  monthSnapshot,
  pendingCount,
  type FinanceAllocation,
  type FinanceNature,
  type PaymentMethod,
} from "@/lib/utils/finance";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Gravação da Gestão Financeira da Primo Invest. O banco aplica as regras
 * (permissão finance.write, categoria do mesmo tipo, nada apagado, pago só
 * muda a classificação, pagamento não passa do que falta, transferência
 * estornada pelos dois lados); aqui só traduzimos os erros.
 */
async function guard() {
  const m = await requireActiveMembership();
  if (!can(m.permissions, PERMISSION.financeWrite)) {
    throw new Error("Seu perfil não pode lançar na Gestão Financeira.");
  }
  return m;
}

function friendly(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === "P0001") return error.message;
  if (error.code === "42501") return "Seu perfil não tem permissão para esta ação na Gestão Financeira.";
  if (error.code === "23505") return "Já existe um registro com esse nome.";
  if (error.message.includes("finance_entries_cancel_check") || error.message.includes("finance_movements_reverse_check")) {
    return "Informe o motivo (pelo menos 10 caracteres).";
  }
  return unexpectedFailure(error, fallback);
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

const isDate = (v: string | null | undefined): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));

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
    if (!isDate(input.openingDate)) return { ok: false, error: "Informe a data do saldo inicial." };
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
      ? await expectRows(supabase.from("finance_accounts").update(row).eq("id", input.id).eq("organization_id", organizationId))
      : await supabase.from("finance_accounts").insert({ ...row, organization_id: organizationId });
    if (error) return { ok: false, error: friendly(error, "Não foi possível salvar a conta.") };
    revalidateFinance();
    return { ok: true };
  });
}

// ── Categorias e centros de custo ───────────────────────────────────
export async function saveFinanceCategory(input: {
  id?: string;
  kind: "income" | "expense";
  name: string;
  isActive: boolean;
  defaultNature?: FinanceNature | null;
  /** Orçamento mensal (só despesas). undefined = não mexe; null = sem orçamento. */
  monthlyBudget?: number | null;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const nature = input.kind === "expense" ? (input.defaultNature ?? null) : null;
    const { error } = input.id
      ? await expectRows(supabase
          .from("finance_categories")
          .update({
            name: input.name.trim(),
            is_active: input.isActive,
            default_nature: nature,
            ...(input.monthlyBudget !== undefined && input.kind === "expense" ? { monthly_budget: input.monthlyBudget } : {}),
          })
          .eq("id", input.id)
          .eq("organization_id", organizationId))
      : await supabase
          .from("finance_categories")
          .insert({ organization_id: organizationId, kind: input.kind, name: input.name.trim(), default_nature: nature });
    if (error) {
      if ("code" in error && error.code === "42703") return { ok: false, error: "O orçamento ainda não foi ativado no banco (falta rodar o comando do orçamento)." };
      return { ok: false, error: friendly(error, "Não foi possível salvar a categoria.") };
    }
    revalidateFinance();
    return { ok: true };
  });
}

export async function saveFinanceCostCenter(input: { id?: string; name: string; isActive: boolean; monthlyBudget?: number | null }): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const { error } = input.id
      ? await expectRows(supabase
          .from("finance_cost_centers")
          .update({ name: input.name.trim(), is_active: input.isActive, ...(input.monthlyBudget !== undefined ? { monthly_budget: input.monthlyBudget } : {}) })
          .eq("id", input.id)
          .eq("organization_id", organizationId))
      : await supabase.from("finance_cost_centers").insert({ organization_id: organizationId, name: input.name.trim() });
    if (error) {
      if ("code" in error && error.code === "42703") return { ok: false, error: "O orçamento por área ainda não foi ativado no banco (falta rodar o comando)." };
      return { ok: false, error: friendly(error, "Não foi possível salvar o centro de custo.") };
    }
    revalidateFinance();
    return { ok: true };
  });
}

// ── Lançamentos ─────────────────────────────────────────────────────
type EntryClassification = {
  description: string;
  categoryId: string;
  nature: FinanceNature | null;
  competenceDate: string | null;
  paymentMethod: PaymentMethod | null;
  counterparty: string;
  notes: string;
  /** Divisão por centro de custo (percentuais somando 100); vazio = sem divisão. */
  allocations: FinanceAllocation[];
  /** Operação de carta ligada (opcional) e o cliente dela. */
  contractId?: string | null;
  clientId?: string | null;
};

export type NewEntryInput = EntryClassification & {
  kind: "income" | "expense";
  accountId: string | null;
  amount: number;
  dueDate: string;
  /** Repetição: de quanto em quanto tempo e quantos lançamentos ao todo (1 = não repete). */
  repeatEvery: RepeatEvery;
  repeatCount: number;
  /** Só na repetição personalizada: de quantos em quantos meses (1 a 24). */
  repeatIntervalMonths?: number;
  /** Já pago/recebido: registra o pagamento logo após criar (só o primeiro, se repetir). */
  settledNow: boolean;
  settledOn: string | null;
};

async function saveAllocations(supabase: Awaited<ReturnType<typeof createClient>>, entryId: string, allocations: FinanceAllocation[]) {
  return supabase.rpc("finance_set_allocations", {
    p_entry_id: entryId,
    p_items: allocations.map((a) => ({ cost_center_id: a.costCenterId, share: a.share })),
  });
}

export async function createFinanceEntries(input: NewEntryInput): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!(input.amount > 0)) return { ok: false, error: "Informe um valor maior que zero." };
    if (!isDate(input.dueDate)) return { ok: false, error: "Informe o vencimento." };
    const repeat = Math.min(Math.max(Math.trunc(input.repeatCount || 1), 1), 60);
    const every: RepeatEvery = input.repeatEvery ?? "month";
    const interval = Math.min(Math.max(Math.trunc(input.repeatIntervalMonths || 1), 1), 24);
    if (input.settledNow && (!input.accountId || !isDate(input.settledOn))) {
      return { ok: false, error: "Para lançar já pago, escolha a conta e a data do pagamento." };
    }
    const group = repeat > 1 ? crypto.randomUUID() : null;
    const competence = isDate(input.competenceDate) ? input.competenceDate : null;
    const rows = Array.from({ length: repeat }, (_, i) => ({
      organization_id: organizationId,
      kind: input.kind,
      description: repeat > 1 ? `${input.description.trim()} (${i + 1}/${repeat})` : input.description.trim(),
      category_id: input.categoryId,
      account_id: input.accountId,
      amount: input.amount,
      due_date: repeatDate(input.dueDate, every, i, interval),
      competence_date: competence ? repeatDate(competence, every, i, interval) : null,
      nature: input.kind === "expense" ? input.nature : null,
      payment_method: input.paymentMethod,
      counterparty: input.counterparty.trim() || null,
      notes: input.notes.trim() || null,
      contract_id: input.contractId ?? null,
      client_id: input.contractId ? (input.clientId ?? null) : null,
      recurrence_group_id: group,
      recurrence_index: group ? i + 1 : null,
    }));
    const supabase = await createClient();
    // Um único insert: ou entram todas as repetições, ou nenhuma.
    const { data, error } = await supabase.from("finance_entries").insert(rows).select("id, due_date").order("due_date");
    if (error) return { ok: false, error: friendly(error, "Não foi possível lançar.") };
    const created = (data ?? []) as { id: string; due_date: string }[];
    revalidateFinance();

    if (input.allocations.length > 0) {
      for (const row of created) {
        const { error: aErr } = await saveAllocations(supabase, row.id, input.allocations);
        if (aErr) {
          return { ok: false, error: `Lançamento criado, mas a divisão por área não foi salva: ${friendly(aErr, "tente de novo pelo botão Editar.")}` };
        }
      }
    }

    if (input.settledNow && created[0]) {
      const { error: pErr } = await supabase.from("finance_movements").insert({
        organization_id: organizationId,
        kind: "payment",
        entry_id: created[0].id,
        account_id: input.accountId,
        direction: input.kind === "income" ? "in" : "out",
        amount: input.amount,
        moved_on: input.settledOn,
        settles_entry: true,
        method: input.paymentMethod,
      });
      if (pErr) {
        return {
          ok: false,
          error: `Lançamento criado em aberto, mas o pagamento não foi registrado: ${friendly(pErr, "use o botão Pagar/Receber.")}`,
        };
      }
    }
    return { ok: true };
  });
}

export async function updateFinanceEntry(
  input: EntryClassification & {
    id: string;
    accountId: string | null;
    amount: number;
    dueDate: string;
  },
): Promise<Result> {
  return run(async () => {
    const { organizationId, fullName } = await guard();
    const who = fullName || "Alguém da equipe";
    const supabase = await createClient();
    const { data: current, error: rErr } = await supabase
      .from("finance_entries")
      .select("id, kind, status, due_date, amount, notes")
      .eq("id", input.id)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (rErr) return { ok: false, error: friendly(rErr, "Não foi possível ler o lançamento.") };
    if (!current) return { ok: false, error: "Lançamento não encontrado." };
    if (current.status === "cancelled") return { ok: false, error: "Lançamento cancelado não pode ser alterado." };

    const classification = {
      description: input.description.trim(),
      category_id: input.categoryId,
      nature: current.kind === "expense" ? input.nature : null,
      competence_date: isDate(input.competenceDate) ? input.competenceDate : input.dueDate,
      payment_method: input.paymentMethod,
      counterparty: input.counterparty.trim() || null,
      notes: input.notes.trim() || null,
    };
    // Pago: só a classificação muda. Em aberto: também valor, vencimento e conta prevista.
    let patch: Record<string, unknown> = classification;
    if (current.status === "planned") {
      if (!(input.amount > 0)) return { ok: false, error: "Informe um valor maior que zero." };
      if (!isDate(input.dueDate)) return { ok: false, error: "Informe o vencimento." };
      patch = {
        ...classification,
        amount: input.amount,
        due_date: input.dueDate,
        account_id: input.accountId,
        ...(input.contractId !== undefined ? { contract_id: input.contractId, client_id: input.contractId ? (input.clientId ?? null) : null } : {}),
      };
      // Histórico visível: cada troca de vencimento ou de valor fica registrada nas observações.
      const changes: string[] = [];
      const br = (iso: string) => iso.split("-").reverse().join("/");
      const money = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      if (current.due_date !== input.dueDate) changes.push(`vencimento de ${br(current.due_date)} para ${br(input.dueDate)}`);
      if (Math.abs(Number(current.amount) - input.amount) > 0.004) changes.push(`valor de ${money(Number(current.amount))} para ${money(input.amount)}`);
      if (changes.length) {
        const { todayInBrasilia } = await import("@/lib/utils/date-br");
        const line = `[${br(todayInBrasilia())}] ${who} alterou ${changes.join(" e ")}.`;
        const base = (classification.notes ?? "").trim();
        patch.notes = (base ? `${base}\n${line}` : line).slice(-2000);
      }
    }
    const { data, error } = await supabase
      .from("finance_entries")
      .update(patch)
      .eq("id", input.id)
      .eq("organization_id", organizationId)
      .select("id");
    if (error) return { ok: false, error: friendly(error, "Não foi possível salvar o lançamento.") };
    if (!data?.length) return { ok: false, error: "Nada foi alterado. O seu perfil pode não ter permissão." };
    const { error: aErr } = await saveAllocations(supabase, input.id, input.allocations);
    revalidateFinance();
    if (aErr) return { ok: false, error: `Lançamento salvo, mas a divisão por área não: ${friendly(aErr, "tente de novo.")}` };
    return { ok: true };
  });
}

/**
 * Repetição (5.3): "Alterar o valor desta e das próximas" ou "Encerrar a
 * repetição" (cancela, com motivo, esta e as próximas que ainda estão em
 * aberto e sem pagamento). O histórico anterior não muda.
 */
export async function manageRecurrence(input: {
  groupId: string;
  fromDueDate: string;
  action: "amount" | "end";
  amount?: number;
  reason?: string;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!isDate(input.fromDueDate)) return { ok: false, error: "Data inválida." };
    const supabase = await createClient();
    const { data: rows, error: rErr } = await supabase
      .from("finance_entries")
      .select("id, due_date")
      .eq("organization_id", organizationId)
      .eq("recurrence_group_id", input.groupId)
      .eq("status", "planned")
      .gte("due_date", input.fromDueDate)
      .order("due_date");
    if (rErr) return { ok: false, error: friendly(rErr, "Não foi possível ler a repetição.") };
    const ids = ((rows ?? []) as { id: string }[]).map((r) => r.id);
    if (!ids.length) return { ok: false, error: "Não há lançamentos em aberto nesta repetição a partir desta data." };
    // Só os que ainda não receberam pagamento.
    const { data: paid, error: paidError } = await supabase.from("finance_movements").select("entry_id").in("entry_id", ids).eq("status", "active");
    // Sem esta conferência, lançamento já pago seria alterado ou cancelado.
    if (paidError) return { ok: false, error: friendly(paidError, "Não foi possível conferir os pagamentos desta repetição. Nada foi alterado.") };
    const withPayment = new Set(((paid ?? []) as { entry_id: string }[]).map((p) => p.entry_id));
    const target = ids.filter((id) => !withPayment.has(id));
    if (!target.length) return { ok: false, error: "Os lançamentos restantes já têm pagamento registrado; altere um por um." };

    if (input.action === "amount") {
      if (!(Number(input.amount) > 0)) return { ok: false, error: "Informe o novo valor." };
      const { error } = await expectRows(supabase
        .from("finance_entries")
        .update({ amount: Math.round(Number(input.amount) * 100) / 100 })
        .in("id", target)
        .eq("organization_id", organizationId));
      if (error) return { ok: false, error: friendly(error, "Não foi possível alterar o valor.") };
    } else {
      const reason = (input.reason ?? "").trim();
      if (reason.length < 10) return { ok: false, error: "Informe o motivo (pelo menos 10 caracteres)." };
      for (const id of target) {
        const { error } = await supabase.rpc("finance_cancel_entry", { p_entry_id: id, p_reason: `Repetição encerrada: ${reason}` });
        if (error) return { ok: false, error: friendly(error, "Não foi possível encerrar a repetição.") };
      }
    }
    revalidateFinance();
    return { ok: true };
  });
}

/** Pagamento ou recebimento (inteiro ou parcial) de um lançamento em aberto. */
export async function registerFinancePayment(input: {
  entryId: string;
  accountId: string;
  movedOn: string;
  amount: number;
  /** Encerra o lançamento mesmo com valor diferente (juros, multa ou desconto). */
  settles: boolean;
  method: PaymentMethod | null;
  notes: string;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!(input.amount > 0)) return { ok: false, error: "Informe o valor pago ou recebido." };
    if (!isDate(input.movedOn)) return { ok: false, error: "Informe a data." };
    if (!input.accountId) return { ok: false, error: "Escolha a conta." };
    const supabase = await createClient();
    const { error } = await supabase.from("finance_movements").insert({
      organization_id: organizationId,
      kind: "payment",
      entry_id: input.entryId,
      account_id: input.accountId,
      // O banco acerta a direção pelo tipo do lançamento.
      direction: "out",
      amount: Math.round(input.amount * 100) / 100,
      moved_on: input.movedOn,
      settles_entry: input.settles,
      method: input.method,
      notes: input.notes.trim() || null,
    });
    if (error) return { ok: false, error: friendly(error, "Não foi possível registrar.") };
    revalidateFinance();
    return { ok: true };
  });
}

/** Estorno de um pagamento/recebimento: sai do saldo e do realizado; o lançamento volta a ficar em aberto. */
export async function reverseFinanceMovement(input: { id: string; reason: string }): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (input.reason.trim().length < 10) return { ok: false, error: "Informe o motivo (pelo menos 10 caracteres)." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("finance_movements")
      .update({ status: "reversed", reverse_reason: input.reason.trim() })
      .eq("id", input.id)
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .select("id");
    if (error) return { ok: false, error: friendly(error, "Não foi possível estornar.") };
    if (!data?.length) return { ok: false, error: "Esta movimentação já foi estornada." };
    revalidateFinance();
    return { ok: true };
  });
}

/** Cancelar lançamento: estorna os pagamentos ativos (se houver) e cancela, tudo junto. */
export async function cancelFinanceEntry(input: { id: string; reason: string }): Promise<Result> {
  return run(async () => {
    await guard();
    if (input.reason.trim().length < 10) return { ok: false, error: "Informe o motivo (pelo menos 10 caracteres)." };
    const supabase = await createClient();
    const { error } = await supabase.rpc("finance_cancel_entry", { p_entry_id: input.id, p_reason: input.reason.trim() });
    if (error) return { ok: false, error: friendly(error, "Não foi possível cancelar.") };
    revalidateFinance();
    return { ok: true };
  });
}

// ── Fechamento do mês (Etapa A1) ────────────────────────────────────
/**
 * Fecha o mês: o retrato e a contagem de pendências são calculados AQUI, no
 * servidor, com os dados do banco (a tela não manda números).
 */
export async function closeFinanceMonth(input: { month: string }): Promise<Result> {
  return run(async () => {
    const m = await requireActiveMembership();
    if (!can(m.permissions, PERMISSION.financeClose)) return { ok: false, error: "Seu perfil não pode fechar o mês." };
    if (!/^\d{4}-\d{2}$/.test(input.month)) return { ok: false, error: "Mês inválido." };
    const { getFinanceData } = await import("@/lib/data/finance");
    const { todayInBrasilia } = await import("@/lib/utils/date-br");
    const data = await getFinanceData(m.organizationId);
    const today = todayInBrasilia();
    const snapshot = monthSnapshot({ ...data, month: input.month });
    const pending = pendingCount(closingChecklist({ ...data, month: input.month, today }));
    const supabase = await createClient();
    const { error } = await supabase.rpc("finance_close_month", {
      p_org: m.organizationId,
      p_month: `${input.month}-01`,
      p_snapshot: { ...snapshot, fechadoEm: today },
      p_pending: pending,
    });
    if (error) return { ok: false, error: friendly(error, "Não foi possível fechar o mês.") };
    revalidateFinance();
    return { ok: true };
  });
}

export async function reopenFinanceMonth(input: { month: string; reason: string }): Promise<Result> {
  return run(async () => {
    const m = await requireActiveMembership();
    if (!can(m.permissions, PERMISSION.financeClose)) return { ok: false, error: "Seu perfil não pode reabrir o mês." };
    if (input.reason.trim().length < 10) return { ok: false, error: "Explique o motivo (pelo menos 10 caracteres)." };
    const supabase = await createClient();
    const { error } = await supabase.rpc("finance_reopen_month", { p_org: m.organizationId, p_month: `${input.month}-01`, p_reason: input.reason.trim() });
    if (error) return { ok: false, error: friendly(error, "Não foi possível reabrir o mês.") };
    revalidateFinance();
    return { ok: true };
  });
}

// ── Dados de exemplo ────────────────────────────────────────────────
/** Cria contas, receitas, despesas, pagamentos e uma transferência de EXEMPLO, com datas relativas a hoje. */
export async function loadFinanceSamples(): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const { error } = await supabase.rpc("finance_load_samples", { p_org: organizationId });
    if (error) return { ok: false, error: friendly(error, "Não foi possível carregar os exemplos.") };
    revalidateFinance();
    return { ok: true };
  });
}

/** Apaga só o que é exemplo. Dados reais nunca são tocados. */
export async function removeFinanceSamples(): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const { error } = await supabase.rpc("finance_remove_samples", { p_org: organizationId });
    if (error) return { ok: false, error: friendly(error, "Não foi possível remover os exemplos.") };
    revalidateFinance();
    return { ok: true };
  });
}

// ── Transferências entre contas próprias ────────────────────────────
export async function createFinanceTransfer(input: {
  fromAccountId: string;
  toAccountId: string;
  date: string;
  amount: number;
  notes: string;
}): Promise<Result> {
  return run(async () => {
    await guard();
    if (!(input.amount > 0)) return { ok: false, error: "Informe um valor maior que zero." };
    if (!isDate(input.date)) return { ok: false, error: "Informe a data." };
    const supabase = await createClient();
    const { error } = await supabase.rpc("finance_transfer", {
      p_from: input.fromAccountId,
      p_to: input.toAccountId,
      p_date: input.date,
      p_amount: Math.round(input.amount * 100) / 100,
      p_notes: input.notes.trim() || null,
    });
    if (error) return { ok: false, error: friendly(error, "Não foi possível transferir.") };
    revalidateFinance();
    return { ok: true };
  });
}

export async function reverseFinanceTransfer(input: { groupId: string; reason: string }): Promise<Result> {
  return run(async () => {
    await guard();
    if (input.reason.trim().length < 10) return { ok: false, error: "Informe o motivo (pelo menos 10 caracteres)." };
    const supabase = await createClient();
    const { error } = await supabase.rpc("finance_reverse_transfer", { p_group: input.groupId, p_reason: input.reason.trim() });
    if (error) return { ok: false, error: friendly(error, "Não foi possível estornar a transferência.") };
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
    const { data: linked, error: lErr } = await supabase
      .from("finance_entries")
      .update({ document_id: doc.id })
      .eq("id", input.entryId)
      .eq("organization_id", organizationId)
      .select("id");
    if (lErr || !linked?.length) return { ok: false, error: "O comprovante foi guardado no Cofre, mas não pôde ser ligado ao lançamento." };
    revalidateFinance();
    return { ok: true };
  });
}

/**
 * Exemplos de custos fixos, variáveis, extraordinários e compra de bens nas
 * categorias do item 5.1, em 3 meses (até o mês atual), marcados como
 * exemplo — "Remover exemplos" apaga junto. Usa a conta de exemplo; exige
 * os exemplos básicos carregados antes.
 */
export async function loadCostSamples(): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const { todayInBrasilia } = await import("@/lib/utils/date-br");
    const today = todayInBrasilia();

    const { data: acc } = await supabase
      .from("finance_accounts")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("is_sample", true)
      .eq("name", "Conta movimento (exemplo)")
      .maybeSingle();
    if (!acc) return { ok: false, error: "Carregue primeiro os exemplos básicos (botão Carregar exemplos)." };
    const { count } = await supabase
      .from("finance_entries")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("is_sample", true)
      .like("description", "%(exemplo de custo)%");
    if (count) return { ok: false, error: "Os exemplos de custos já estão carregados." };

    const [{ data: cats }, { data: centers }] = await Promise.all([
      supabase.from("finance_categories").select("id, name").eq("organization_id", organizationId).eq("kind", "expense"),
      supabase.from("finance_cost_centers").select("id, name").eq("organization_id", organizationId),
    ]);
    const catId = (n: string) => ((cats ?? []) as { id: string; name: string }[]).find((c) => c.name.toLowerCase() === n.toLowerCase())?.id;
    const centerId = (n: string) => ((centers ?? []) as { id: string; name: string }[]).find((c) => c.name.toLowerCase() === n.toLowerCase())?.id;

    type S = { cat: string; nature: FinanceNature; amount: number; day: number; area: string; who: string; monthly: boolean };
    const plan: S[] = [
      { cat: "Internet", nature: "fixed", amount: 199.9, day: 5, area: "Infraestrutura", who: "Provedor de exemplo", monthly: true },
      { cat: "Telefonia", nature: "fixed", amount: 129.9, day: 5, area: "Comercial", who: "Operadora de exemplo", monthly: true },
      { cat: "Sistemas e softwares", nature: "fixed", amount: 890, day: 8, area: "Tecnologia", who: "Fornecedor de software de exemplo", monthly: true },
      { cat: "Hospedagem e infraestrutura digital", nature: "fixed", amount: 320, day: 8, area: "Tecnologia", who: "Hospedagem de exemplo", monthly: true },
      { cat: "Salários e remunerações fixas", nature: "fixed", amount: 8500, day: 5, area: "Gestão", who: "Equipe (exemplo)", monthly: true },
      { cat: "Contabilidade", nature: "fixed", amount: 1200, day: 10, area: "Financeiro", who: "Escritório contábil de exemplo", monthly: true },
      { cat: "Serviços contratados recorrentes", nature: "fixed", amount: 600, day: 12, area: "Administração", who: "Prestador de exemplo", monthly: true },
      { cat: "Comissões comerciais", nature: "variable", amount: 2300, day: 15, area: "Comercial", who: "Equipe comercial (exemplo)", monthly: true },
      { cat: "Campanhas de publicidade", nature: "variable", amount: 1800, day: 3, area: "Marketing", who: "Agência de exemplo", monthly: true },
      { cat: "Taxas por transação", nature: "variable", amount: 145.3, day: 2, area: "Financeiro", who: "Banco de exemplo", monthly: true },
      { cat: "Serviços cobrados por utilização", nature: "variable", amount: 260, day: 6, area: "Tecnologia", who: "Serviço de exemplo", monthly: true },
      { cat: "Custos de aquisição de clientes", nature: "variable", amount: 950, day: 9, area: "Marketing", who: "Parceiro de mídia de exemplo", monthly: true },
      { cat: "Despesas relacionadas a vendas", nature: "variable", amount: 410, day: 11, area: "Comercial", who: "Fornecedor de exemplo", monthly: true },
      { cat: "Reformas", nature: "extraordinary", amount: 4500, day: 18, area: "Infraestrutura", who: "Construtora de exemplo", monthly: false },
      { cat: "Gastos não recorrentes", nature: "extraordinary", amount: 700, day: 20, area: "Administração", who: "Fornecedor de exemplo", monthly: false },
      { cat: "Compra de equipamentos", nature: "asset", amount: 3200, day: 14, area: "Tecnologia", who: "Loja de exemplo", monthly: false },
      { cat: "Aquisição de mobiliário", nature: "asset", amount: 2100, day: 16, area: "Infraestrutura", who: "Loja de móveis de exemplo", monthly: false },
    ];
    const missing = plan.filter((p) => !catId(p.cat)).map((p) => p.cat);
    if (missing.length) return { ok: false, error: `Faltam as categorias: ${missing.join(", ")}. Rode o comando das categorias de custos.` };

    const thisMonth = today.slice(0, 7);
    const months = [-2, -1, 0].map((n) => addMonthsLocal(`${thisMonth}-01`, n).slice(0, 7));
    // Monta tudo antes e grava em poucos passos (rápido e sem ficar pela metade).
    type Row = { plan: S; due: string; amount: number; isPaid: boolean; paidOn: string };
    const rows: Row[] = [];
    for (const p of plan) {
      for (const m of p.monthly ? months : [months[1]]) {
        const due = `${m}-${String(p.day).padStart(2, "0")}`;
        // Pago se já venceu; no mês atual, o que vence até o dia 10 entra pago hoje
        // (para os cartões do mês já mostrarem valores). O resto fica a pagar.
        const earlyThisMonth = m === thisMonth && p.day <= 10 && due > today;
        const factor = p.nature === "variable" ? ([0.8, 1.15, 1][months.indexOf(m)] ?? 1) : 1;
        rows.push({ plan: p, due, amount: Math.round(p.amount * factor * 100) / 100, isPaid: due <= today || earlyThisMonth, paidOn: due <= today ? due : today });
      }
    }
    const { data: inserted, error } = await supabase
      .from("finance_entries")
      .insert(
        rows.map((r) => ({
          organization_id: organizationId,
          kind: "expense",
          description: `${r.plan.cat} (exemplo de custo)`,
          category_id: catId(r.plan.cat),
          account_id: acc.id,
          amount: r.amount,
          due_date: r.due,
          nature: r.plan.nature,
          payment_method: "pix",
          counterparty: r.plan.who,
          is_sample: true,
          notes: "Dado de exemplo — use \"Remover exemplos\" na Visão geral para apagar.",
        })),
      )
      .select("id");
    if (error || !inserted || inserted.length !== rows.length) {
      return { ok: false, error: friendly(error ?? { message: "" }, "Não foi possível criar os exemplos.") };
    }
    const ids = (inserted as { id: string }[]).map((x) => x.id);
    const allocs = rows
      .map((r, i) => ({ r, id: ids[i], area: centerId(r.plan.area) }))
      .filter((x) => x.area)
      .map((x) => ({ organization_id: organizationId, entry_id: x.id, cost_center_id: x.area, share: 100 }));
    if (allocs.length) {
      const { error: aErr } = await supabase.from("finance_entry_allocations").insert(allocs);
      if (aErr) return { ok: false, error: friendly(aErr, "Não foi possível definir as áreas dos exemplos.") };
    }
    const pays = rows
      .map((r, i) => ({ r, id: ids[i] }))
      .filter((x) => x.r.isPaid)
      .map((x) => ({
        organization_id: organizationId,
        kind: "payment",
        entry_id: x.id,
        account_id: acc.id,
        direction: "out",
        amount: x.r.amount,
        moved_on: x.r.paidOn,
        settles_entry: true,
        method: "pix",
        is_sample: true,
      }));
    if (pays.length) {
      const { error: mErr } = await supabase.from("finance_movements").insert(pays);
      if (mErr) return { ok: false, error: friendly(mErr, "Não foi possível registrar os pagamentos de exemplo.") };
    }
    // Receitas de exemplo no mesmo período, para o caixa de exemplo ficar realista.
    const { data: incCat } = await supabase
      .from("finance_categories")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("kind", "income")
      .ilike("name", "Receitas comerciais")
      .maybeSingle();
    if (incCat) {
      const incomes = months.map((m, i) => ({ m, amount: [22000, 26500, 24000][i], due: m === thisMonth ? today : `${m}-25` }));
      const { data: incIns, error: iErr } = await supabase
        .from("finance_entries")
        .insert(
          incomes.map((x) => ({
            organization_id: organizationId,
            kind: "income",
            description: "Receitas comerciais do mês (exemplo de custo)",
            category_id: incCat.id,
            account_id: acc.id,
            amount: x.amount,
            due_date: x.due,
            payment_method: "transferencia",
            counterparty: "Clientes de exemplo",
            is_sample: true,
            notes: "Dado de exemplo — use \"Remover exemplos\" na Visão geral para apagar.",
          })),
        )
        .select("id");
      if (iErr) return { ok: false, error: friendly(iErr, "As despesas de exemplo entraram, mas as receitas não.") };
      if (incIns) {
        const { error: incMovError } = await supabase.from("finance_movements").insert(
          (incIns as { id: string }[]).map((x, i) => ({
            organization_id: organizationId,
            kind: "payment",
            entry_id: x.id,
            account_id: acc.id,
            direction: "in",
            amount: incomes[i].amount,
            moved_on: incomes[i].due,
            settles_entry: true,
            method: "transferencia",
            is_sample: true,
          })),
        );
        if (incMovError) return { ok: false, error: friendly(incMovError, "As receitas de exemplo entraram, mas sem o recebimento.") };
      }
    }
    const created = rows.length;
    revalidateFinance();
    return created ? { ok: true } : { ok: false, error: "Nenhum exemplo criado." };
  });
}

function addMonthsLocal(date: string, n: number): string {
  const [y, m] = date.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}

// ── Receita das operações de carta (item 14) ─────────────────────────
export async function saveFinanceSettings(input: { operationCommissionPct: number; operationCommissionDays: number; operationIncomeCategoryId: string | null }): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!(input.operationCommissionPct >= 0 && input.operationCommissionPct <= 100)) return { ok: false, error: "O percentual precisa ficar entre 0 e 100." };
    const days = Math.trunc(input.operationCommissionDays);
    if (!(days >= 0 && days <= 365)) return { ok: false, error: "O prazo precisa ficar entre 0 e 365 dias." };
    const supabase = await createClient();
    const { error } = await supabase.from("finance_settings").upsert(
      {
        organization_id: organizationId,
        operation_commission_pct: Math.round(input.operationCommissionPct * 10000) / 10000,
        operation_commission_days: days,
        operation_income_category_id: input.operationIncomeCategoryId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "organization_id" },
    );
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205") return { ok: false, error: "A receita das operações ainda não foi ativada no banco (falta rodar o comando)." };
      return { ok: false, error: friendly(error, "Não foi possível salvar a configuração.") };
    }
    revalidateFinance();
    return { ok: true };
  });
}

/** Cria a receita "a receber" de cada operação de carta que ainda não tem (sem duplicar). */
export async function generateOperationIncome(): Promise<Result & { created?: number }> {
  try {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("finance_generate_operation_income", { p_org: organizationId });
    if (error) return { ok: false, error: friendly(error, "Não foi possível gerar as receitas das operações.") };
    revalidateFinance();
    return { ok: true, created: Number(data ?? 0) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Não foi possível concluir." };
  }
}

/** Item 14: cria uma tarefa em Tarefas lembrando o vencimento de um lançamento em aberto. */
export async function createDueReminder(input: { entryId: string }): Promise<Result> {
  return run(async () => {
    const { organizationId, userId } = await guard();
    const supabase = await createClient();
    const { data: e, error } = await supabase
      .from("finance_entries")
      .select("id, kind, description, amount, due_date, status, client_id, contract_id")
      .eq("id", input.entryId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (error || !e) return { ok: false, error: "Lançamento não encontrado." };
    if (e.status !== "planned") return { ok: false, error: "Só dá para criar lembrete de lançamento em aberto." };
    const marker = `[financeiro:${e.id}]`;
    const { data: existing } = await supabase
      .from("tasks")
      .select("id")
      .eq("organization_id", organizationId)
      .ilike("description", `%${marker}%`)
      .not("status", "in", "(completed,cancelled)")
      .limit(1);
    if (existing && existing.length) return { ok: false, error: "Já existe um lembrete em aberto para este lançamento (veja em Tarefas)." };
    const { todayInBrasilia } = await import("@/lib/utils/date-br");
    const br = (iso: string) => iso.split("-").reverse().join("/");
    const money = Number(e.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const { error: tErr } = await supabase.from("tasks").insert({
      organization_id: organizationId,
      assigned_to: userId,
      title: `${e.kind === "income" ? "Receber" : "Pagar"}: ${e.description}`.slice(0, 200),
      description: `Vencimento ${br(e.due_date)} · ${money}. Abrir na Gestão Financeira: /financeiro/lancamentos?id=${e.id} ${marker}`,
      due_at: `${e.due_date}T09:00:00-03:00`,
      priority: e.due_date < todayInBrasilia() ? "high" : "normal",
      status: "pending",
      category: e.kind === "income" ? "cobranca" : "outro",
      client_id: e.client_id,
      consortium_contract_id: e.contract_id,
    });
    if (tErr) return { ok: false, error: friendly(tErr, "Não foi possível criar o lembrete.") };
    revalidatePath("/tarefas");
    return { ok: true };
  });
}
