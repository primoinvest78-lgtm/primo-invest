"use server";

import { revalidatePath } from "next/cache";

import { can, PERMISSION } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expectRows, unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";

/**
 * Metas comerciais mensais (Etapa 5b). Só com a permissão "Definir metas
 * comerciais" (o banco confere de novo). Uma meta por pessoa e mês: se já
 * existir, os valores são atualizados.
 */
export async function saveSalesTarget(input: {
  memberId: string;
  month: string; // AAAA-MM
  creditTarget: number;
  operationsTarget: number;
  notes: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { organizationId, permissions } = await requireActiveMembership();
    if (!can(permissions, PERMISSION.commercialTargets)) return { ok: false, error: "Seu perfil não pode definir metas comerciais." };
    if (!/^\d{4}-\d{2}$/.test(input.month)) return { ok: false, error: "Escolha o mês." };
    if (!Number.isFinite(input.creditTarget) || input.creditTarget < 0) return { ok: false, error: "Meta de crédito inválida." };
    if (!Number.isInteger(input.operationsTarget) || input.operationsTarget < 0) return { ok: false, error: "Meta de operações inválida." };
    if (input.creditTarget === 0 && input.operationsTarget === 0) return { ok: false, error: "Informe a meta de crédito ou de operações." };
    const supabase = await createClient();
    const month = `${input.month}-01`;
    const values = { credit_target: input.creditTarget, operations_target: input.operationsTarget, notes: input.notes.trim() || null };
    const { data: existing, error: existingError } = await supabase
      .from("sales_targets")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("member_user_id", input.memberId)
      .eq("month", month)
      .maybeSingle();
    if (existingError) return { ok: false, error: unexpectedFailure(existingError, "Não foi possível conferir a meta atual.") };
    const { error } = existing
      ? await expectRows(supabase.from("sales_targets").update(values).eq("id", existing.id))
      : await supabase.from("sales_targets").insert({ ...values, organization_id: organizationId, member_user_id: input.memberId, month });
    if (error) {
      if (error.message.includes("não é da equipe")) return { ok: false, error: "A pessoa escolhida não é da equipe." };
      return { ok: false, error: unexpectedFailure(error, "Não foi possível salvar a meta.") };
    }
    revalidatePath("/desempenho", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: unexpectedFailure(e, "Não foi possível salvar a meta.") };
  }
}
