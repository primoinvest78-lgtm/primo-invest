"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";
import { expectRows } from "@/lib/supabase/expect-rows";
import { isValidCnpj, normalizeCnpj } from "@/lib/utils/cnpj";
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


/* ────────────────────────────────────────────────────────────────
 * Fase 3 — Administradoras
 * ──────────────────────────────────────────────────────────────── */

export type AdministratorInput = {
  id: string | null;
  name: string;
  legalName: string;
  cnpj: string;
  website: string;
  notes: string;
};

export async function saveAdministrator(input: AdministratorInput): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const name = input.name.trim();
  if (name.length < 2) return { ok: false, error: "Informe o nome da administradora." };
  const cnpj = normalizeCnpj(input.cnpj);
  if (cnpj && !isValidCnpj(cnpj)) return { ok: false, error: "CNPJ inválido. Confira os números." };

  const supabase = await createClient();
  const row = {
    name,
    legal_name: input.legalName.trim() || null,
    cnpj: cnpj || null,
    website: input.website.trim() || null,
    notes: input.notes.trim() || null,
  };
  const { error } = input.id
    ? await expectRows(supabase.from("consortium_administrators").update(row).eq("id", input.id).eq("organization_id", organizationId))
    : await supabase.from("consortium_administrators").insert({ ...row, organization_id: organizationId });
  if (error) {
    const code = "code" in error ? error.code : undefined;
    if (code === "23505") {
      return { ok: false, error: error.message.includes("cnpj") ? "Já existe uma administradora com este CNPJ." : "Já existe uma administradora com este nome." };
    }
    console.error("[cartas de crédito] falha ao salvar administradora:", error);
    return { ok: false, error: error.message.startsWith("Nenhum registro") ? error.message : "Não foi possível salvar a administradora." };
  }
  revalidatePath("/cartas-de-credito/administradoras");
  revalidatePath("/cartas-de-credito/nova-operacao");
  return { ok: true };
}

export async function setAdministratorStatus(id: string, status: "ACTIVE" | "INACTIVE"): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const supabase = await createClient();
  const { error } = await expectRows(
    supabase.from("consortium_administrators").update({ status }).eq("id", id).eq("organization_id", organizationId),
  );
  if (error) return { ok: false, error: "Não foi possível alterar a situação da administradora." };
  revalidatePath("/cartas-de-credito/administradoras");
  revalidatePath("/cartas-de-credito/nova-operacao");
  return { ok: true };
}

/* ────────────────────────────────────────────────────────────────
 * Fase 3 — Nova Operação
 * ──────────────────────────────────────────────────────────────── */

const normCode = (v: string) => v.trim().toLowerCase().replace(/^0+(?=\d)/, "");

/** A cota (administradora + grupo + número) já tem titular vigente? */
export async function checkQuotaAvailability(
  administratorId: string,
  groupNumber: string,
  quotaNumber: string,
): Promise<{ available: boolean; existing?: { id: string; clientName: string | null } }> {
  const { organizationId } = await requireActiveMembership();
  if (!administratorId || !groupNumber.trim() || !quotaNumber.trim()) return { available: true };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("consortium_contracts")
    .select("id, group_number, quota_number, status, client:clients!consortium_contracts_client_id_fkey(full_name)")
    .eq("organization_id", organizationId)
    .eq("administrator_id", administratorId)
    .not("status", "in", "(transferred,cancelled)");
  if (error) throw error;
  const hit = ((data ?? []) as unknown as { id: string; group_number: string | null; quota_number: string | null; client: { full_name: string } | null }[])
    .find((c) => normCode(c.group_number ?? "") === normCode(groupNumber) && normCode(c.quota_number ?? "") === normCode(quotaNumber));
  return hit ? { available: false, existing: { id: hit.id, clientName: hit.client?.full_name ?? null } } : { available: true };
}

export type NewOperationPayload = {
  clientId: string;
  operationType: "NEW_ADHESION" | "CONTEMPLATED_PURCHASE";
  originChannel: string | null;
  originDetails: string;
  primoRole: string;
  primoRoleDetails: string;
  responsibleId: string | null;
  administratorId: string;
  contractNumber: string;
  consortiumType: string;
  category: string;
  assetDescription: string;
  regulationReference: string;
  informationSource: string;
  informationCheckedAt: string | null;
  groupNumber: string;
  quotaNumber: string;
  quotaIdentifier: string;
  creditAmount: number | null;
  installmentAmount: number | null;
  totalInstallments: number | null;
  paidInstallments: number | null;
  startDate: string | null;
  installmentDueDay: number | null;
  adjustmentIndex: string;
  notes: string;
  /** Valores atuais (viram o primeiro extrato, com data e fonte). */
  statement: {
    referenceDate: string;
    source: string;
    confidence: string;
    updatedCredit: number | null;
    outstandingBalance: number | null;
    totalPaid: number | null;
    overdueInstallments: number | null;
    bidAmount: number | null;
    embeddedBidAmount: number | null;
    netAvailableEstimate: number | null;
  } | null;
  contemplation: {
    contemplationDate: string;
    method: string;
    assemblyNumber: number | null;
    assemblyDate: string | null;
    minutesNumber: string;
    creditAtContemplation: number | null;
    updatedCredit: number | null;
    yieldsInformed: number | null;
    bidPaid: number | null;
    embeddedBid: number | null;
    outstandingBalance: number | null;
    remainingInstallments: number | null;
    source: string;
    guaranteesNotes: string;
    notes: string;
  } | null;
};

export async function createCreditLetterOperation(input: NewOperationPayload): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const today = todayInBrasilia();
  for (const d of [input.startDate, input.informationCheckedAt, input.statement?.referenceDate, input.contemplation?.contemplationDate]) {
    if (d && d > today) return { ok: false, error: "Datas não podem ser futuras." };
  }
  const nums = [input.creditAmount, input.installmentAmount, input.totalInstallments, input.paidInstallments,
    input.statement?.updatedCredit, input.statement?.outstandingBalance, input.contemplation?.bidPaid, input.contemplation?.embeddedBid];
  if (nums.some((v) => v !== null && v !== undefined && (!Number.isFinite(v) || v < 0))) {
    return { ok: false, error: "Confira os valores: há número inválido ou negativo." };
  }
  const st = input.statement;
  const hasStatementValue = st && [st.updatedCredit, st.outstandingBalance, st.totalPaid, st.overdueInstallments, st.bidAmount, st.embeddedBidAmount, st.netAvailableEstimate].some((v) => v !== null);
  const c = input.contemplation;

  const payload = {
    organization_id: organizationId,
    client_id: input.clientId,
    operation_type: input.operationType,
    origin_channel: input.originChannel,
    origin_details: input.originDetails,
    primo_role: input.primoRole,
    primo_role_details: input.primoRoleDetails,
    responsible_id: input.responsibleId,
    administrator_id: input.administratorId,
    contract_number: input.contractNumber,
    consortium_type: input.consortiumType,
    category: input.category,
    asset_description: input.assetDescription,
    regulation_reference: input.regulationReference,
    information_source: input.informationSource,
    information_checked_at: input.informationCheckedAt,
    group_number: input.groupNumber,
    quota_number: input.quotaNumber,
    quota_identifier: input.quotaIdentifier,
    credit_amount: input.creditAmount,
    installment_amount: input.installmentAmount,
    total_installments: input.totalInstallments,
    paid_installments: input.paidInstallments ?? 0,
    start_date: input.startDate,
    installment_due_day: input.installmentDueDay,
    adjustment_index: input.adjustmentIndex,
    notes: input.notes,
    statement: hasStatementValue && st
      ? {
          reference_date: st.referenceDate, source: st.source, confidence: st.confidence,
          updated_credit: st.updatedCredit, outstanding_balance: st.outstandingBalance, total_paid: st.totalPaid,
          overdue_installments: st.overdueInstallments, bid_amount: st.bidAmount, embedded_bid_amount: st.embeddedBidAmount,
          net_available_estimate: st.netAvailableEstimate, installment_amount: input.installmentAmount,
          total_installments: input.totalInstallments, paid_installments: input.paidInstallments,
        }
      : null,
    contemplation: input.operationType === "CONTEMPLATED_PURCHASE" && c
      ? {
          contemplation_date: c.contemplationDate, method: c.method, assembly_number: c.assemblyNumber,
          assembly_date: c.assemblyDate, minutes_number: c.minutesNumber, credit_at_contemplation: c.creditAtContemplation,
          updated_credit: c.updatedCredit, yields_informed: c.yieldsInformed, bid_paid: c.bidPaid, embedded_bid: c.embeddedBid,
          outstanding_balance: c.outstandingBalance, remaining_installments: c.remainingInstallments, source: c.source,
          guarantees_notes: c.guaranteesNotes, notes: c.notes,
        }
      : null,
  };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_credit_letter_operation", { p: payload });
  if (error) {
    console.error("[cartas de crédito] falha ao cadastrar operação:", error.code, error.message);
    if (error.code === "P0001") return { ok: false, error: error.message };
    if (error.code === "23505") {
      return { ok: false, error: "Esta cota (administradora, grupo e número) já pertence a outra carta vigente. Nada foi gravado." };
    }
    if (error.code === "42501") return { ok: false, error: "Seu perfil não tem permissão para cadastrar operações." };
    if (error.code === "23514") return { ok: false, error: "Algum valor não passou nas regras (ex.: lance embutido maior que o lance). Nada foi gravado." };
    return { ok: false, error: "Não foi possível cadastrar a operação. Nada foi gravado — tente de novo." };
  }
  revalidateCreditLetter(String(data));
  return { ok: true, id: String(data) };
}
