"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";
import { expectRows } from "@/lib/supabase/expect-rows";
import { todayInBrasilia } from "@/lib/utils/date-br";

export type StatementInput = {
  contractId: string;
  referenceDate: string;
  source: string;
  sourceDetails: string;
  confidence: string;
  contractedCredit: number | null;
  updatedCredit: number | null;
  totalPaid: number | null;
  outstandingBalance: number | null;
  futureInstallmentsAmount: number | null;
  installmentAmount: number | null;
  totalInstallments: number | null;
  paidInstallments: number | null;
  openInstallments: number | null;
  overdueInstallments: number | null;
  bidAmount: number | null;
  embeddedBidAmount: number | null;
  netAvailableEstimate: number | null;
  evidenceDocumentId: string | null;
  correctsStatementId: string | null;
  correctionReason: string;
  notes: string;
};

const SOURCES = new Set([
  "ADMINISTRATOR_STATEMENT", "ADMINISTRATOR_PORTAL", "ADMINISTRATOR_DECLARATION",
  "CLIENT_INFORMED", "INTERNAL_CALCULATION", "OTHER",
]);
const CONFIDENCES = new Set(["CONFIRMED", "ESTIMATED", "PENDING"]);

export type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Registra um extrato (somente inclusão — o banco recusa alterar ou apagar).
 * Correção = novo extrato que aponta o anterior, com motivo.
 * Erros de regra voltam como resposta para a mensagem chegar ao usuário.
 */
export async function recordStatement(input: StatementInput): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.referenceDate)) return { ok: false, error: "Informe a data de referência do extrato." };
  if (input.referenceDate > todayInBrasilia()) return { ok: false, error: "A data de referência não pode ser futura." };
  if (!SOURCES.has(input.source)) return { ok: false, error: "Escolha a fonte da informação." };
  if (!CONFIDENCES.has(input.confidence)) return { ok: false, error: "Indique se o valor é confirmado, estimado ou pendente." };
  if (input.source === "OTHER" && !input.sourceDetails.trim()) return { ok: false, error: "Descreva qual é a outra fonte." };
  if (input.correctsStatementId && input.correctionReason.trim().length < 10) {
    return { ok: false, error: "Explique o motivo da correção (pelo menos 10 caracteres)." };
  }
  if (input.embeddedBidAmount !== null && input.bidAmount !== null && input.embeddedBidAmount > input.bidAmount) {
    return { ok: false, error: "O lance embutido não pode ser maior que o lance total." };
  }
  const values = [
    input.contractedCredit, input.updatedCredit, input.totalPaid, input.outstandingBalance,
    input.futureInstallmentsAmount, input.installmentAmount, input.totalInstallments, input.paidInstallments,
    input.openInstallments, input.overdueInstallments, input.bidAmount, input.embeddedBidAmount, input.netAvailableEstimate,
  ];
  if (values.every((v) => v === null)) return { ok: false, error: "Informe pelo menos um valor do extrato." };
  if (values.some((v) => v !== null && (!Number.isFinite(v) || v < 0))) return { ok: false, error: "Os valores não podem ser negativos." };

  const supabase = await createClient();
  const { error } = await supabase.from("consortium_statements").insert({
    organization_id: organizationId,
    contract_id: input.contractId,
    reference_date: input.referenceDate,
    source: input.source,
    source_details: input.sourceDetails.trim() || null,
    confidence: input.confidence,
    contracted_credit: input.contractedCredit,
    updated_credit: input.updatedCredit,
    total_paid: input.totalPaid,
    outstanding_balance: input.outstandingBalance,
    future_installments_amount: input.futureInstallmentsAmount,
    installment_amount: input.installmentAmount,
    total_installments: input.totalInstallments,
    paid_installments: input.paidInstallments,
    open_installments: input.openInstallments,
    overdue_installments: input.overdueInstallments,
    bid_amount: input.bidAmount,
    embedded_bid_amount: input.embeddedBidAmount,
    net_available_estimate: input.netAvailableEstimate,
    evidence_document_id: input.evidenceDocumentId,
    corrects_statement_id: input.correctsStatementId,
    correction_reason: input.correctsStatementId ? input.correctionReason.trim() : null,
    notes: input.notes.trim() || null,
  });
  if (error) {
    console.error("[cartas de crédito] falha ao registrar extrato:", error.code, error.message);
    if (error.code === "42501") return { ok: false, error: "Seu perfil não tem permissão para registrar extratos." };
    if (error.code === "P0001") return { ok: false, error: error.message };
    return { ok: false, error: "Não foi possível registrar o extrato. Confira os valores e tente de novo." };
  }

  revalidateCreditLetter(input.contractId);
  return { ok: true };
}

function revalidateCreditLetter(contractId: string) {
  revalidatePath("/cartas-de-credito");
  revalidatePath("/cartas-de-credito/carteira");
  revalidatePath(`/cartas-de-credito/carteira/${contractId}`);
  revalidatePath("/cartas-de-credito/extratos");
}

export type OperationInput = {
  contractId: string;
  operationType: string | null;
  originChannel: string | null;
  originDetails: string;
  primoRole: string;
  primoRoleDetails: string;
  responsibleId: string | null;
  quotaIdentifier: string;
  adjustmentIndex: string;
};

const OPERATION_TYPES = new Set(["NEW_ADHESION", "CONTEMPLATED_PURCHASE", "TRANSFER_IN"]);
const ORIGINS = new Set(["DIRECT", "REFERRAL", "PARTNER", "BROKER", "TRANSFER", "OTHER"]);
const PRIMO_ROLES = new Set(["TO_CONFIRM", "COMMERCIAL_REPRESENTATION", "ADVISORY", "INTERMEDIATION", "OTHER"]);

/** Dados da operação da carta (módulo Cartas de Crédito). Não mexe nos dados do contrato de Consórcios. */
export async function updateCreditLetterOperation(input: OperationInput): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (input.operationType && !OPERATION_TYPES.has(input.operationType)) return { ok: false, error: "Tipo de operação inválido." };
  if (input.originChannel && !ORIGINS.has(input.originChannel)) return { ok: false, error: "Origem inválida." };
  if (!PRIMO_ROLES.has(input.primoRole)) return { ok: false, error: "Papel do PRIMO inválido." };

  const supabase = await createClient();
  const { error } = await expectRows(
    supabase
      .from("consortium_contracts")
      .update({
        operation_type: input.operationType,
        origin_channel: input.originChannel,
        origin_details: input.originDetails.trim() || null,
        primo_role: input.primoRole,
        primo_role_details: input.primoRoleDetails.trim() || null,
        responsible_id: input.responsibleId,
        quota_identifier: input.quotaIdentifier.trim() || null,
        adjustment_index: input.adjustmentIndex.trim() || null,
      })
      .eq("id", input.contractId)
      .eq("organization_id", organizationId),
  );
  if (error) {
    console.error("[cartas de crédito] falha ao salvar operação:", error);
    return { ok: false, error: error.message.startsWith("Nenhum registro") ? error.message : "Não foi possível salvar os dados da operação. Tente de novo." };
  }
  revalidateCreditLetter(input.contractId);
  return { ok: true };
}
