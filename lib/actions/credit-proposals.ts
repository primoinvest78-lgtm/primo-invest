"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";
import { simulationProblems, type ProposalStatus } from "@/lib/utils/credit-proposal";

type Result = { ok: true; id: string } | { ok: false; error: string };

/**
 * Propostas de carta (Etapa 5a). O banco numera, calcula a parcela e o
 * total e trava as mudanças (só rascunho muda de valor; nada é apagado);
 * aqui validamos e traduzimos os erros.
 */

function friendly(error: { code?: string; message: string }, fallback: string): string {
  const m = error.message;
  if (m.includes("credit_proposals_reason_check")) return "Informe o motivo (mínimo 5 caracteres).";
  for (const known of [
    "A oportunidade precisa ter um cliente",
    "Envie a proposta antes",
    "Proposta enviada não muda",
    "Proposta aceita não muda",
    "Proposta recusada ou cancelada",
    "Administradora não encontrada",
    "Oportunidade não encontrada",
  ]) {
    if (m.includes(known)) return m;
  }
  if (error.code === "42501") return "Seu perfil não pode alterar propostas.";
  return unexpectedFailure(error, fallback);
}

export type ProposalInput = {
  id?: string;
  opportunityId: string;
  administratorId: string | null;
  consortiumType: string | null;
  creditAmount: number;
  termMonths: number;
  adminFeePct: number;
  reserveFundPct: number;
  insuranceMonthly: number;
  adjustmentIndex: string | null;
  validUntil: string | null;
  notes: string;
};

export async function saveProposal(input: ProposalInput): Promise<Result> {
  try {
    const { organizationId, role } = await requireActiveMembership();
    if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
    const problems = simulationProblems(input);
    if (problems.length) return { ok: false, error: problems[0] };
    const supabase = await createClient();
    const row = {
      administrator_id: input.administratorId,
      consortium_type: input.consortiumType || null,
      credit_amount: input.creditAmount,
      term_months: input.termMonths,
      admin_fee_pct: input.adminFeePct,
      reserve_fund_pct: input.reserveFundPct,
      insurance_monthly: input.insuranceMonthly,
      adjustment_index: input.adjustmentIndex?.trim() || null,
      valid_until: input.validUntil || null,
      notes: input.notes.trim() || null,
    };
    const res = input.id
      ? await supabase.from("credit_proposals").update(row).eq("id", input.id).eq("organization_id", organizationId).select("id").single()
      : await supabase
          .from("credit_proposals")
          .insert({ ...row, organization_id: organizationId, opportunity_id: input.opportunityId })
          .select("id")
          .single();
    if (res.error) return { ok: false, error: friendly(res.error, "Não foi possível salvar a proposta.") };
    revalidatePath(`/oportunidades/${input.opportunityId}`);
    return { ok: true, id: res.data.id };
  } catch (e) {
    return { ok: false, error: unexpectedFailure(e, "Não foi possível salvar a proposta.") };
  }
}

export async function setProposalStatus(input: {
  id: string;
  opportunityId: string;
  status: Exclude<ProposalStatus, "draft">;
  reason?: string;
}): Promise<Result> {
  try {
    const { organizationId, role } = await requireActiveMembership();
    if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
    if ((input.status === "rejected" || input.status === "cancelled") && (input.reason ?? "").trim().length < 5) {
      return { ok: false, error: "Informe o motivo (mínimo 5 caracteres)." };
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("credit_proposals")
      .update({ status: input.status, ...(input.reason ? { decision_reason: input.reason.trim() } : {}) })
      .eq("id", input.id)
      .eq("organization_id", organizationId)
      .select("id")
      .single();
    if (error) return { ok: false, error: friendly(error, "Não foi possível mudar a situação da proposta.") };
    revalidatePath(`/oportunidades/${input.opportunityId}`);
    return { ok: true, id: data.id };
  } catch (e) {
    return { ok: false, error: unexpectedFailure(e, "Não foi possível mudar a situação da proposta.") };
  }
}
