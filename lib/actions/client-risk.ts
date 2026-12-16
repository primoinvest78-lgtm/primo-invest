"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";
import {
  computeSuitability,
  missingAnswers,
  SUITABILITY_QUESTIONS,
  SUITABILITY_VERSION,
  validUntil,
  type SuitabilityAnswers,
} from "@/lib/utils/suitability";

/**
 * Registra uma nova avaliação de perfil de risco (suitability). A nota e o
 * perfil são calculados AQUI, no servidor, a partir das respostas — a tela
 * não manda o resultado pronto. Avaliações anteriores não são alteradas:
 * viram histórico (a vigente é a mais recente).
 */
export async function createRiskEvaluation(input: {
  clientId: string;
  answers: SuitabilityAnswers;
  validMonths: number;
  notes: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { organizationId, role, userId } = await requireActiveMembership();
    if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
    if (missingAnswers(input.answers).length) return { ok: false, error: "Responda todas as perguntas." };
    if (![6, 12, 24].includes(input.validMonths)) return { ok: false, error: "Escolha a validade." };
    const supabase = await createClient();
    const { data: client } = await supabase.from("clients").select("id").eq("id", input.clientId).eq("organization_id", organizationId).maybeSingle();
    if (!client) return { ok: false, error: "Cliente não encontrado." };

    const result = computeSuitability(input.answers);
    const from = todayInBrasilia();
    const { error } = await supabase.from("client_risk_profiles").insert({
      organization_id: organizationId,
      client_id: input.clientId,
      risk_tolerance: result.profile,
      investment_objective: result.objective,
      investment_horizon: result.horizon,
      score: result.score,
      questionnaire_data: {
        version: SUITABILITY_VERSION,
        answers: SUITABILITY_QUESTIONS.map((q) => ({ id: q.id, question: q.text, answer: q.options[input.answers[q.id]], points: input.answers[q.id] })),
        notes: input.notes.trim() || null,
      },
      valid_from: from,
      valid_until: validUntil(from, input.validMonths),
      status: "active",
      created_by: userId,
    });
    if (error) return { ok: false, error: unexpectedFailure(error, "Não foi possível registrar a avaliação. Tente de novo.") };
    revalidatePath(`/clientes/${input.clientId}`);
    revalidatePath("/clientes");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: unexpectedFailure(e, "Não foi possível registrar a avaliação. Tente de novo.") };
  }
}
