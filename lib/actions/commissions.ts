"use server";

import { revalidatePath } from "next/cache";

import { can, PERMISSION } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expectRows, unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";
import type { CommissionRule } from "@/lib/utils/commissions";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Gravação das Comissões da equipe (Etapa 4c). As regras do negócio ficam no
 * banco (calculate_commissions, approve_commission, cancel_commission e as
 * travas das tabelas); aqui só checamos a permissão e traduzimos os erros.
 */
async function guard() {
  const m = await requireActiveMembership();
  if (!can(m.permissions, PERMISSION.financeWrite)) throw new Error("Seu perfil não pode cuidar das comissões.");
  return m;
}

function friendly(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === "P0001") return error.message;
  if (error.code === "42501") return "Seu perfil não tem permissão para esta ação nas comissões.";
  if (error.message.includes("commission_rules_value_check")) return "Informe o percentual OU o valor fixo da regra.";
  if (error.message.includes("commission_rules_period_check")) return "O fim da vigência precisa ser depois do início.";
  if (error.message.includes("commission_rules_name_check") || error.message.includes("name_check")) return "Dê um nome à regra (mínimo 3 letras).";
  if (error.message.includes("percent_check")) return "O percentual precisa ser maior que zero e no máximo 100.";
  return unexpectedFailure(error, fallback);
}

async function run(fn: () => Promise<Result | { ok: true; count: number }>) {
  try {
    return await fn();
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Não foi possível concluir." };
  }
}

function revalidateAll() {
  revalidatePath("/financeiro", "layout");
  revalidatePath("/dashboard");
}

export type RuleInput = Omit<CommissionRule, "id" | "isActive"> & { id?: string; isActive?: boolean };

export async function saveCommissionRule(input: RuleInput): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const row = {
      name: input.name.trim(),
      member_user_id: input.memberUserId,
      member_role: input.memberUserId ? null : input.memberRole,
      operation_type: input.operationType,
      calc_type: input.calcType,
      percent: input.calcType === "percent" ? input.percent : null,
      fixed_amount: input.calcType === "fixed" ? input.fixedAmount : null,
      valid_from: input.validFrom,
      valid_until: input.validUntil || null,
      notes: input.notes?.trim() || null,
      ...(input.isActive === undefined ? {} : { is_active: input.isActive }),
    };
    const { error } = input.id
      ? await expectRows(supabase.from("commission_rules").update(row).eq("id", input.id).eq("organization_id", organizationId))
      : await supabase.from("commission_rules").insert({ ...row, organization_id: organizationId });
    if (error) return { ok: false, error: friendly(error, "Não foi possível salvar a regra.") };
    revalidateAll();
    return { ok: true };
  }) as Promise<Result>;
}

export async function setCommissionRuleActive(id: string, isActive: boolean): Promise<Result> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const { error } = await expectRows(supabase.from("commission_rules").update({ is_active: isActive }).eq("id", id).eq("organization_id", organizationId));
    if (error) return { ok: false, error: friendly(error, "Não foi possível mudar a regra.") };
    revalidateAll();
    return { ok: true };
  }) as Promise<Result>;
}

export async function calculateCommissions(): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  return run(async () => {
    const { organizationId } = await guard();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("calculate_commissions", { p_org_id: organizationId });
    if (error) return { ok: false, error: friendly(error, "Não foi possível calcular as comissões.") };
    revalidateAll();
    return { ok: true, count: Number(data ?? 0) };
  }) as Promise<{ ok: true; count: number } | { ok: false; error: string }>;
}

export async function approveCommission(input: { id: string; dueDate: string; accountId: string | null }): Promise<Result> {
  return run(async () => {
    await guard();
    const supabase = await createClient();
    const { error } = await supabase.rpc("approve_commission", { p_commission_id: input.id, p_due_date: input.dueDate, p_account_id: input.accountId });
    if (error) return { ok: false, error: friendly(error, "Não foi possível aprovar a comissão.") };
    revalidateAll();
    return { ok: true };
  }) as Promise<Result>;
}

export async function cancelCommission(input: { id: string; reason: string }): Promise<Result> {
  return run(async () => {
    await guard();
    if (input.reason.trim().length < 10) return { ok: false, error: "Explique o motivo (mínimo 10 caracteres)." };
    const supabase = await createClient();
    const { error } = await supabase.rpc("cancel_commission", { p_commission_id: input.id, p_reason: input.reason.trim() });
    if (error) return { ok: false, error: friendly(error, "Não foi possível cancelar a comissão.") };
    revalidateAll();
    return { ok: true };
  }) as Promise<Result>;
}
