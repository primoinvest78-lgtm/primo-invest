"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";
import { expectRows, unexpectedFailure } from "@/lib/supabase/expect-rows";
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
  revalidatePath("/cartas-de-credito/documentos");
  revalidatePath("/cartas-de-credito/transferencias");
  revalidatePath("/cartas-de-credito/contemplacoes");
  revalidatePath("/cartas-de-credito/pos-contemplacao");
  revalidatePath(`/consorcios/contratos/${contractId}`);
}

function friendly(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === "P0001") return error.message;
  if (error.code === "42501") return "Seu perfil não tem permissão para esta ação.";
  if (error.message.startsWith("Nenhum registro")) return error.message;
  return unexpectedFailure(error, fallback);
}

const OPERATION_TYPES = new Set(["NEW_ADHESION", "CONTEMPLATED_PURCHASE", "TRANSFER_IN"]);
const ORIGINS = new Set(["DIRECT", "REFERRAL", "PARTNER", "BROKER", "TRANSFER", "OTHER"]);
const PRIMO_ROLES = new Set(["TO_CONFIRM", "COMMERCIAL_REPRESENTATION", "ADVISORY", "INTERMEDIATION", "OTHER"]);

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
  if (error) return { ok: false, error: friendly(error, "Não foi possível alterar a situação da administradora.") };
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
  /** Etapa 3c: oportunidade de origem (a função marca como ganha se estiver aberta). */
  originOpportunityId?: string | null;
  /** Etapa 5a: proposta aceita de origem (a função liga a proposta à operação). */
  originProposalId?: string | null;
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
    origin_opportunity_id: input.originOpportunityId ?? null,
    origin_proposal_id: input.originProposalId ?? null,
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
  if (input.originOpportunityId) {
    revalidatePath("/oportunidades");
    revalidatePath(`/oportunidades/${input.originOpportunityId}`);
  }
  return { ok: true, id: String(data) };
}


/* ────────────────────────────────────────────────────────────────
 * Fase 4 — Documentos
 * ──────────────────────────────────────────────────────────────── */

const DOC_TYPES = new Set([
  "CONTRACT", "REGULATION", "STATEMENT", "ASSEMBLY_MINUTES", "ADMINISTRATOR_DECLARATION", "PAYMENT_RECEIPT",
  "BALANCE_STATEMENT", "USAGE_CONDITIONS", "GUARANTEE", "TRANSFER_DOCUMENTS", "TRANSFER_APPROVAL", "COMMUNICATION", "OTHER",
]);

/** Registra um arquivo já enviado ao armazenamento privado (pasta da organização). */
export async function registerCreditLetterDocument(input: {
  contractId: string;
  name: string;
  docType: string;
  clientVisible: boolean;
  storagePath: string;
  fileSize: number;
  mimeType: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (!DOC_TYPES.has(input.docType)) return { ok: false, error: "Escolha o tipo do documento." };
  if (!input.name.trim()) return { ok: false, error: "Informe o nome do documento." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_credit_letter_document", {
    p: {
      organization_id: organizationId, contract_id: input.contractId, name: input.name, doc_type: input.docType,
      client_visible: input.clientVisible, storage_path: input.storagePath, file_size: input.fileSize, mime_type: input.mimeType,
    },
  });
  if (error) {
    console.error("[cartas de crédito] falha ao registrar documento:", error.code, error.message);
    return { ok: false, error: friendly(error, "Não foi possível registrar o documento.") };
  }
  revalidateCreditLetter(input.contractId);
  return { ok: true, id: String(data) };
}

export async function setDocumentClientVisibility(documentId: string, contractId: string, visible: boolean): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const supabase = await createClient();
  const { error } = await expectRows(
    supabase.from("documents").update({ client_visible: visible }).eq("id", documentId).eq("organization_id", organizationId).eq("consortium_contract_id", contractId),
  );
  if (error) return { ok: false, error: friendly(error as { code?: string; message: string }, "Não foi possível alterar a visibilidade.") };
  revalidateCreditLetter(contractId);
  return { ok: true };
}

export async function setDocumentArchived(documentId: string, contractId: string, archived: boolean): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const supabase = await createClient();
  const { error } = await expectRows(
    supabase.from("documents").update({ status: archived ? "archived" : "active" }).eq("id", documentId).eq("organization_id", organizationId).eq("consortium_contract_id", contractId),
  );
  if (error) return { ok: false, error: friendly(error as { code?: string; message: string }, "Não foi possível arquivar o documento.") };
  revalidateCreditLetter(contractId);
  return { ok: true };
}

const EVIDENCE_COLUMN = {
  minutes: "minutes_document_id",
  declaration: "administrator_declaration_document_id",
  statement: "statement_document_id",
} as const;

/** Vincula (ou desvincula) a ata, a declaração ou o extrato como evidência da cota contemplada. */
export async function linkContemplationEvidence(
  contractId: string,
  kind: keyof typeof EVIDENCE_COLUMN,
  documentId: string | null,
): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const supabase = await createClient();
  const { error } = await expectRows(
    supabase.from("credit_letter_contemplations").update({ [EVIDENCE_COLUMN[kind]]: documentId }).eq("contract_id", contractId).eq("organization_id", organizationId),
  );
  if (error) return { ok: false, error: friendly(error as { code?: string; message: string }, "Não foi possível vincular a evidência.") };
  revalidateCreditLetter(contractId);
  return { ok: true };
}

/** Situação da contemplação: confirmada pela administradora (exige declaração) ou com divergência. */
export async function setContemplationStatus(
  contractId: string,
  status: "DOCUMENTED" | "CONFIRMED_BY_ADMINISTRATOR" | "DIVERGENT",
  notes: string,
): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (status === "DIVERGENT" && notes.trim().length < 5) return { ok: false, error: "Descreva a divergência encontrada." };
  const supabase = await createClient();
  const patch: Record<string, unknown> = { contemplation_status: status };
  if (notes.trim()) patch.notes = notes.trim();
  const { error } = await expectRows(
    supabase.from("credit_letter_contemplations").update(patch).eq("contract_id", contractId).eq("organization_id", organizationId),
  );
  if (error) {
    const e = error as { code?: string; message: string };
    if (e.code === "23514") return { ok: false, error: "Para confirmar, vincule antes a declaração da administradora." };
    return { ok: false, error: friendly(e, "Não foi possível alterar a situação da contemplação.") };
  }
  revalidateCreditLetter(contractId);
  return { ok: true };
}

/* ────────────────────────────────────────────────────────────────
 * Fase 4 — Transferências
 * ──────────────────────────────────────────────────────────────── */

export async function requestTransfer(input: {
  contractId: string;
  fromClientId: string | null;
  fromHolderName: string;
  toClientId: string;
  reason: string;
  administratorProtocol: string;
}): Promise<ActionResult> {
  const { organizationId, role, userId } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (!input.toClientId) return { ok: false, error: "Escolha o novo titular." };
  if (!input.fromClientId && !input.fromHolderName.trim()) return { ok: false, error: "Informe o titular atual." };
  if (input.fromClientId && input.fromClientId === input.toClientId) return { ok: false, error: "O novo titular precisa ser diferente do atual." };
  const supabase = await createClient();
  const { error } = await supabase.from("credit_letter_transfers").insert({
    organization_id: organizationId,
    contract_id: input.contractId,
    from_client_id: input.fromClientId,
    from_holder_name: input.fromHolderName.trim() || null,
    to_client_id: input.toClientId,
    reason: input.reason.trim() || null,
    administrator_protocol: input.administratorProtocol.trim() || null,
    requested_by: userId,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Esta carta já tem uma transferência em andamento." };
    return { ok: false, error: friendly(error, "Não foi possível solicitar a transferência.") };
  }
  revalidateCreditLetter(input.contractId);
  return { ok: true };
}

export async function advanceTransfer(
  transferId: string,
  contractId: string,
  status: "DOCUMENTS_PENDING" | "AWAITING_ADMINISTRATOR",
  administratorProtocol: string,
): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const supabase = await createClient();
  const patch: Record<string, unknown> = { status };
  if (administratorProtocol.trim()) patch.administrator_protocol = administratorProtocol.trim();
  const { error } = await expectRows(
    supabase.from("credit_letter_transfers").update(patch).eq("id", transferId).eq("organization_id", organizationId),
  );
  if (error) return { ok: false, error: friendly(error as { code?: string; message: string }, "Não foi possível atualizar a transferência.") };
  revalidateCreditLetter(contractId);
  return { ok: true };
}

export async function confirmTransfer(transferId: string, contractId: string, approvalDocumentId: string, notes: string): Promise<ActionResult> {
  const { role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (!approvalDocumentId) return { ok: false, error: "Escolha o documento de aprovação da administradora." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_credit_letter_transfer", {
    p_transfer_id: transferId,
    p_approval_document_id: approvalDocumentId,
    p_notes: notes,
  });
  if (error) {
    console.error("[cartas de crédito] falha ao confirmar transferência:", error.code, error.message);
    if (error.code === "23505") return { ok: false, error: "O novo titular já tem outra carta vigente com esta mesma cota." };
    return { ok: false, error: friendly(error, "Não foi possível confirmar a transferência. Nada foi alterado.") };
  }
  revalidateCreditLetter(contractId);
  return { ok: true };
}

export async function closeTransfer(transferId: string, contractId: string, status: "REJECTED" | "CANCELLED", notes: string): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (notes.trim().length < 5) return { ok: false, error: "Explique o motivo (pelo menos 5 caracteres)." };
  const supabase = await createClient();
  const { error } = await expectRows(
    supabase.from("credit_letter_transfers").update({ status, decision_notes: notes.trim() }).eq("id", transferId).eq("organization_id", organizationId),
  );
  if (error) return { ok: false, error: friendly(error as { code?: string; message: string }, "Não foi possível encerrar a transferência.") };
  revalidateCreditLetter(contractId);
  return { ok: true };
}


/** Classifica um documento que ainda está sem tipo (ex.: enviado antes, pelo módulo Consórcios). */
export async function classifyCreditLetterDocument(documentId: string, contractId: string, docType: string): Promise<ActionResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (!DOC_TYPES.has(docType)) return { ok: false, error: "Escolha o tipo do documento." };
  const supabase = await createClient();
  const { error } = await expectRows(
    supabase
      .from("documents")
      .update({ credit_letter_doc_type: docType })
      .eq("id", documentId)
      .eq("organization_id", organizationId)
      .eq("consortium_contract_id", contractId)
      .is("credit_letter_doc_type", null),
  );
  if (error) return { ok: false, error: friendly(error as { code?: string; message: string }, "Não foi possível classificar o documento.") };
  revalidateCreditLetter(contractId);
  return { ok: true };
}

/**
 * Abre o acompanhamento do crédito (pós-contemplação) a partir da contemplação
 * documentada e CONFIRMADA pela administradora. Valores vêm da contemplação; o banco
 * confere a confirmação, a carta e o papel (open_credit_letter_credit).
 */
export async function openCreditLetterCredit(
  contemplationId: string,
  contractId: string,
  updatedCredit: number | null,
  notes: string,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  if (updatedCredit !== null && (!Number.isFinite(updatedCredit) || updatedCredit < 0)) {
    return { ok: false, error: "Crédito atualizado inválido." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_credit_letter_credit", {
    p_contemplation_id: contemplationId,
    p_updated_credit: updatedCredit,
    p_notes: notes.trim() || null,
  });
  if (error) return { ok: false, error: friendly(error, "Não foi possível abrir o acompanhamento do crédito.") };
  revalidateCreditLetter(contractId);
  revalidatePath("/consorcios/motor");
  return { ok: true, id: data as string };
}

export type ContractEditorInput = {
  contractId: string;
  /** Dados do contrato (o titular não entra: mudar titular é Transferência). */
  contract: {
    administratorName: string;
    contractNumber: string;
    consortiumType: string;
    groupNumber: string;
    quotaNumber: string;
    assetDescription: string;
    creditAmount: number | null;
    installmentAmount: number | null;
    totalInstallments: number | null;
    paidInstallments: number | null;
    adminFeePercentage: number | null;
    reserveFundPercentage: number | null;
    insuranceAmount: number | null;
    startDate: string | null;
    endDate: string | null;
    contemplatedAt: string | null;
    status: string;
    notes: string;
  };
  /** Dados da operação da carta. */
  operation: {
    operationType: string | null;
    originChannel: string | null;
    originDetails: string;
    primoRole: string;
    primoRoleDetails: string;
    responsibleId: string | null;
    quotaIdentifier: string;
    adjustmentIndex: string;
  };
  reason: string;
  evidenceDocumentId: string | null;
};

/**
 * Editor único do contrato (Etapa 3e): grava contrato + operação de uma vez
 * (update_credit_letter_contract chama as duas funções de sempre na mesma
 * transação — ou salva tudo, ou nada).
 */
export async function updateCreditLetterContract(input: ContractEditorInput): Promise<ActionResult & { status?: string }> {
  const { role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const op = input.operation;
  if (op.operationType && !OPERATION_TYPES.has(op.operationType)) return { ok: false, error: "Tipo de operação inválido." };
  if (op.originChannel && !ORIGINS.has(op.originChannel)) return { ok: false, error: "Origem inválida." };
  if (!PRIMO_ROLES.has(op.primoRole)) return { ok: false, error: "Papel da Primo Invest inválido." };
  const k = input.contract;
  const nums = [k.creditAmount, k.installmentAmount, k.totalInstallments, k.paidInstallments, k.adminFeePercentage, k.reserveFundPercentage, k.insuranceAmount];
  if (nums.some((v) => v !== null && (!Number.isFinite(v) || v < 0))) return { ok: false, error: "Confira os valores: há número inválido ou negativo." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("update_credit_letter_contract", {
    p: {
      contract_id: input.contractId,
      contract_fields: {
        administrator_name: k.administratorName.trim() || null,
        contract_number: k.contractNumber.trim() || null,
        consortium_type: k.consortiumType.trim() || null,
        group_number: k.groupNumber.trim() || null,
        quota_number: k.quotaNumber.trim() || null,
        asset_description: k.assetDescription.trim() || null,
        credit_amount: k.creditAmount,
        installment_amount: k.installmentAmount,
        total_installments: k.totalInstallments,
        paid_installments: k.paidInstallments ?? 0,
        admin_fee_percentage: k.adminFeePercentage,
        reserve_fund_percentage: k.reserveFundPercentage,
        insurance_amount: k.insuranceAmount,
        start_date: k.startDate,
        end_date: k.endDate,
        contemplated_at: k.contemplatedAt,
        status: k.status,
        notes: k.notes.trim() || null,
      },
      operation_fields: {
        operation_type: op.operationType,
        origin_channel: op.originChannel,
        origin_details: op.originDetails.trim() || null,
        primo_role: op.primoRole,
        primo_role_details: op.primoRoleDetails.trim() || null,
        responsible_id: op.responsibleId,
        quota_identifier: op.quotaIdentifier.trim() || null,
        adjustment_index: op.adjustmentIndex.trim() || null,
      },
      reason: input.reason.trim() || null,
      evidence_document_id: input.evidenceDocumentId,
    },
  });
  if (error) {
    console.error("[cartas de crédito] falha ao salvar contrato:", error.code, error.message);
    if (error.code === "23505" && error.message.includes("consortium_contracts_current_holder_key")) {
      return { ok: false, error: "Esta cota (administradora, grupo e número) já pertence a outra carta vigente. Nada foi gravado." };
    }
    return { ok: false, error: friendly(error, "Não foi possível salvar o contrato. Nada foi gravado — tente de novo.") };
  }
  revalidateCreditLetter(input.contractId);
  revalidatePath(`/consorcios/contratos/${input.contractId}`);
  revalidatePath("/consorcios", "layout");
  revalidatePath("/cartas-de-credito/historico");
  return { ok: true, status: data as string };
}
