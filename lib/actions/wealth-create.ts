"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

/**
 * Cadastro manual no Patrimônio (antes os registros só chegavam por
 * integração ou carga inicial; a tela só editava e excluía). O banco
 * confere a instituição e barra o Visualizador; aqui validamos e
 * traduzimos os erros.
 */

type Result = { ok: true; id: string } | { ok: false; error: string };

async function guard() {
  const m = await requireActiveMembership();
  if (m.role === "viewer") throw new Error("Seu perfil é somente leitura.");
  return m;
}

async function run(fn: () => Promise<Result>, fallback: string): Promise<Result> {
  try {
    return await fn();
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.message.startsWith("Seu perfil") ? e.message : unexpectedFailure(e, fallback) };
  }
}

const money = (v: number | null) => v === null || (Number.isFinite(v) && v >= 0);

async function clientInOrg(organizationId: string, clientId: string | null): Promise<boolean> {
  if (!clientId) return true;
  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").select("id").eq("id", clientId).eq("organization_id", organizationId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

function revalidateWealth(...extra: string[]) {
  revalidatePath("/patrimonio");
  revalidatePath("/dashboard");
  for (const p of extra) revalidatePath(p);
}

export async function createAccount(input: {
  accountName: string;
  institutionName: string;
  accountType: string;
  currency: string;
  clientId: string | null;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (input.accountName.trim().length < 2) return { ok: false, error: "Informe o nome da conta." };
    if (input.institutionName.trim().length < 2) return { ok: false, error: "Informe a instituição." };
    if (!input.accountType) return { ok: false, error: "Escolha o tipo da conta." };
    if (!(await clientInOrg(organizationId, input.clientId))) return { ok: false, error: "Cliente não encontrado." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("financial_accounts")
      .insert({
        organization_id: organizationId,
        account_name: input.accountName.trim(),
        institution_name: input.institutionName.trim(),
        account_type: input.accountType,
        currency: (input.currency || "BRL").toUpperCase().slice(0, 3),
        status: "active",
        client_id: input.clientId,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: unexpectedFailure(error, "Não foi possível cadastrar a conta.") };
    revalidateWealth("/patrimonio/contas", ...(input.clientId ? [`/clientes/${input.clientId}`] : []));
    return { ok: true, id: data.id };
  }, "Não foi possível cadastrar a conta.");
}

export async function createHolding(input: {
  accountId: string;
  productId: string | null;
  newProduct: { name: string; productType: string; institutionName: string } | null;
  quantity: number | null;
  averagePrice: number | null;
  currentPrice: number | null;
  valuation: number;
  asOfDate: string | null;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (!money(input.quantity) || !money(input.averagePrice) || !money(input.currentPrice)) return { ok: false, error: "Quantidade e preços não podem ser negativos." };
    if (!Number.isFinite(input.valuation) || input.valuation < 0) return { ok: false, error: "Informe o valor atual da posição." };
    const supabase = await createClient();
    const { data: account } = await supabase
      .from("financial_accounts")
      .select("id, client_id, institution_name")
      .eq("id", input.accountId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (!account) return { ok: false, error: "Conta não encontrada." };

    let productId = input.productId;
    if (!productId) {
      const p = input.newProduct;
      if (!p || p.name.trim().length < 2 || !p.productType) return { ok: false, error: "Escolha um produto ou informe nome e tipo do produto novo." };
      const { data: prod, error: prodErr } = await supabase
        .from("investment_products")
        .insert({
          organization_id: organizationId,
          name: p.name.trim(),
          product_type: p.productType,
          institution_name: p.institutionName.trim() || account.institution_name,
          currency: "BRL",
          is_active: true,
        })
        .select("id")
        .single();
      if (prodErr) return { ok: false, error: unexpectedFailure(prodErr, "Não foi possível cadastrar o produto.") };
      productId = prod.id;
    } else {
      const { data: prod } = await supabase.from("investment_products").select("id").eq("id", productId).maybeSingle();
      if (!prod) return { ok: false, error: "Produto não encontrado." };
    }

    const { data, error } = await supabase
      .from("holdings")
      .insert({
        organization_id: organizationId,
        financial_account_id: account.id,
        investment_product_id: productId,
        // Sem quantidade, vale o padrão do próprio banco (0 = não informada).
        quantity: input.quantity ?? 0,
        average_price: input.averagePrice,
        current_price: input.currentPrice,
        valuation: input.valuation,
        as_of_date: input.asOfDate || todayInBrasilia(),
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: unexpectedFailure(error, "Não foi possível cadastrar a posição.") };
    revalidateWealth("/patrimonio/investimentos", "/patrimonio/contas", `/patrimonio/contas/${account.id}`, ...(account.client_id ? [`/clientes/${account.client_id}`] : []));
    return { ok: true, id: data.id };
  }, "Não foi possível cadastrar a posição.");
}

export async function createLiability(input: {
  name: string;
  liabilityType: string;
  outstandingAmount: number;
  interestRate: number | null;
  monthlyPayment: number | null;
  maturityDate: string | null;
  currency: string;
  clientId: string | null;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (input.name.trim().length < 2) return { ok: false, error: "Informe a descrição do passivo." };
    if (!Number.isFinite(input.outstandingAmount) || input.outstandingAmount < 0) return { ok: false, error: "Informe o saldo devedor." };
    if (!money(input.monthlyPayment)) return { ok: false, error: "Parcela mensal inválida." };
    if (input.interestRate !== null && (!Number.isFinite(input.interestRate) || input.interestRate < 0 || input.interestRate > 100)) return { ok: false, error: "Taxa de juros inválida." };
    if (!(await clientInOrg(organizationId, input.clientId))) return { ok: false, error: "Cliente não encontrado." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("liabilities")
      .insert({
        organization_id: organizationId,
        name: input.name.trim(),
        liability_type: input.liabilityType || null,
        outstanding_amount: input.outstandingAmount,
        interest_rate: input.interestRate,
        monthly_payment: input.monthlyPayment,
        maturity_date: input.maturityDate || null,
        currency: (input.currency || "BRL").toUpperCase().slice(0, 3),
        status: "active",
        client_id: input.clientId,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: unexpectedFailure(error, "Não foi possível cadastrar o passivo.") };
    revalidateWealth("/patrimonio/passivos", ...(input.clientId ? [`/clientes/${input.clientId}`] : []));
    return { ok: true, id: data.id };
  }, "Não foi possível cadastrar o passivo.");
}

export async function createGoal(input: {
  name: string;
  goalType: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string | null;
  priority: "low" | "normal" | "high";
  clientId: string | null;
}): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    if (input.name.trim().length < 2) return { ok: false, error: "Informe o nome da meta." };
    if (!Number.isFinite(input.targetAmount) || input.targetAmount <= 0) return { ok: false, error: "Informe o valor objetivo." };
    if (!Number.isFinite(input.currentAmount) || input.currentAmount < 0) return { ok: false, error: "Valor atual inválido." };
    if (!["low", "normal", "high"].includes(input.priority)) return { ok: false, error: "Escolha a prioridade." };
    if (!(await clientInOrg(organizationId, input.clientId))) return { ok: false, error: "Cliente não encontrado." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("wealth_goals")
      .insert({
        organization_id: organizationId,
        name: input.name.trim(),
        goal_type: input.goalType || null,
        target_amount: input.targetAmount,
        current_amount: input.currentAmount,
        target_date: input.targetDate || null,
        priority: input.priority,
        status: "active",
        client_id: input.clientId,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: unexpectedFailure(error, "Não foi possível cadastrar a meta.") };
    revalidateWealth("/patrimonio/metas", ...(input.clientId ? [`/clientes/${input.clientId}`] : []));
    return { ok: true, id: data.id };
  }, "Não foi possível cadastrar a meta.");
}
