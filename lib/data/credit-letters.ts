import { getConsortiumContracts, getConsortiumInstallments, type ConsortiumContract } from "@/lib/data/consortiums";
import { createClient } from "@/lib/supabase/server";
import {
  CONTEMPLATED_STATUSES,
  NOT_CURRENT_STATUSES,
  STALE_STATEMENT_DAYS,
} from "@/lib/utils/credit-letter-labels";
import { calendarDaysFromToday, todayInBrasilia } from "@/lib/utils/date-br";
import { isEffectivelyOverdue } from "@/lib/utils/installment-helpers";
import {
  CLOSED_CONTRACT_STATUSES,
  documentationIncomplete,
  OPEN_TRANSFER_STATUSES,
} from "@/lib/utils/credit-letter-documents";

/* ────────────────────────────────────────────────────────────────
 * Extratos e valores (consortium_statements — somente inclusão)
 * ──────────────────────────────────────────────────────────────── */

export type CreditLetterStatement = {
  id: string;
  contractId: string;
  referenceDate: string;
  source: string;
  sourceDetails: string | null;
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
  evidenceDocumentName: string | null;
  correctsStatementId: string | null;
  correctionReason: string | null;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  /** Este extrato foi substituído por uma correção posterior. */
  supersededBy: string | null;
};

const STATEMENT_SELECT = `id, contract_id, reference_date, source, source_details, confidence, contracted_credit,
  updated_credit, total_paid, outstanding_balance, future_installments_amount, installment_amount,
  total_installments, paid_installments, open_installments, overdue_installments, bid_amount,
  embedded_bid_amount, net_available_estimate, evidence_document_id, corrects_statement_id,
  correction_reason, notes, created_by, created_at, evidence:documents(name)`;

type RawStatement = {
  id: string;
  contract_id: string;
  reference_date: string;
  source: string;
  source_details: string | null;
  confidence: string;
  contracted_credit: number | null;
  updated_credit: number | null;
  total_paid: number | null;
  outstanding_balance: number | null;
  future_installments_amount: number | null;
  installment_amount: number | null;
  total_installments: number | null;
  paid_installments: number | null;
  open_installments: number | null;
  overdue_installments: number | null;
  bid_amount: number | null;
  embedded_bid_amount: number | null;
  net_available_estimate: number | null;
  evidence_document_id: string | null;
  corrects_statement_id: string | null;
  correction_reason: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  evidence: { name: string } | null;
};

const num = (v: number | string | null) => (v === null ? null : Number(v));

function mapStatements(rows: RawStatement[]): CreditLetterStatement[] {
  const correctedBy = new Map<string, string>();
  for (const r of rows) if (r.corrects_statement_id) correctedBy.set(r.corrects_statement_id, r.id);
  return rows.map((r) => ({
    id: r.id,
    contractId: r.contract_id,
    referenceDate: r.reference_date,
    source: r.source,
    sourceDetails: r.source_details,
    confidence: r.confidence,
    contractedCredit: num(r.contracted_credit),
    updatedCredit: num(r.updated_credit),
    totalPaid: num(r.total_paid),
    outstandingBalance: num(r.outstanding_balance),
    futureInstallmentsAmount: num(r.future_installments_amount),
    installmentAmount: num(r.installment_amount),
    totalInstallments: r.total_installments,
    paidInstallments: r.paid_installments,
    openInstallments: r.open_installments,
    overdueInstallments: r.overdue_installments,
    bidAmount: num(r.bid_amount),
    embeddedBidAmount: num(r.embedded_bid_amount),
    netAvailableEstimate: num(r.net_available_estimate),
    evidenceDocumentId: r.evidence_document_id,
    evidenceDocumentName: r.evidence?.name ?? null,
    correctsStatementId: r.corrects_statement_id,
    correctionReason: r.correction_reason,
    notes: r.notes,
    createdBy: r.created_by,
    createdAt: r.created_at,
    supersededBy: correctedBy.get(r.id) ?? null,
  }));
}

/** Histórico completo de um contrato, do mais recente para o mais antigo. */
export async function getContractStatements(organizationId: string, contractId: string): Promise<CreditLetterStatement[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("consortium_statements")
    .select(STATEMENT_SELECT)
    .eq("organization_id", organizationId)
    .eq("contract_id", contractId)
    .order("reference_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return mapStatements((data ?? []) as unknown as RawStatement[]);
}

/** Extrato vigente de cada contrato: o mais recente que não foi substituído por correção. */
export async function getLatestStatements(organizationId: string): Promise<Map<string, CreditLetterStatement>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("consortium_statements")
    .select(STATEMENT_SELECT)
    .eq("organization_id", organizationId)
    .order("reference_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  const latest = new Map<string, CreditLetterStatement>();
  for (const s of mapStatements((data ?? []) as unknown as RawStatement[])) {
    if (s.supersededBy) continue;
    if (!latest.has(s.contractId)) latest.set(s.contractId, s);
  }
  return latest;
}

/* ────────────────────────────────────────────────────────────────
 * Equipe (nomes) — profiles só deixa ler o próprio perfil, então os
 * nomes dos colegas vêm da função org_member_directory (só nomes).
 * ──────────────────────────────────────────────────────────────── */

export type TeamMember = { id: string; fullName: string };

export async function getTeamDirectory(organizationId: string): Promise<TeamMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("org_member_directory", { p_org_id: organizationId });
  if (error) throw error;
  return ((data ?? []) as { user_id: string; full_name: string }[]).map((r) => ({ id: r.user_id, fullName: r.full_name }));
}

/* ────────────────────────────────────────────────────────────────
 * Carteira de Cartas
 * ──────────────────────────────────────────────────────────────── */

export type CreditLetter = ConsortiumContract & {
  latestStatement: CreditLetterStatement | null;
  responsibleName: string | null;
  isCurrent: boolean;
  isContemplated: boolean;
  /** Último extrato ausente ou com mais de 60 dias. */
  financialDataStale: boolean;
  lastUpdate: string;
  /** Há transferência de titularidade em aberto. */
  transferPending: boolean;
  /** Falta documento obrigatório para o tipo de operação. */
  documentationIncomplete: boolean;
  /** Operação encerrada (quitada/encerrada). */
  isClosed: boolean;
};

export function toCreditLetter(
  contract: ConsortiumContract,
  latest: CreditLetterStatement | null,
  names: Map<string, string>,
  extras: { docTypes?: string[]; transferPending?: boolean } = {},
): CreditLetter {
  const statementAge = latest ? -calendarDaysFromToday(latest.referenceDate) : null;
  const candidates = [contract.updatedAt ?? contract.createdAt, latest?.createdAt].filter(Boolean) as string[];
  return {
    ...contract,
    latestStatement: latest,
    responsibleName: contract.responsibleId ? (names.get(contract.responsibleId) ?? null) : null,
    isCurrent: !NOT_CURRENT_STATUSES.has(contract.status),
    isContemplated: CONTEMPLATED_STATUSES.has(contract.status) || Boolean(contract.contemplatedAt),
    financialDataStale: statementAge === null || statementAge > STALE_STATEMENT_DAYS,
    lastUpdate: candidates.sort().at(-1) ?? contract.createdAt,
    transferPending: extras.transferPending ?? false,
    documentationIncomplete: documentationIncomplete(contract.operationType, extras.docTypes ?? []),
    isClosed: CLOSED_CONTRACT_STATUSES.has(contract.status),
  };
}

/** Tipos de documento ativos de cada carta (para o checklist). */
export async function getDocTypesByContract(organizationId: string): Promise<Map<string, string[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("consortium_contract_id, credit_letter_doc_type")
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .not("consortium_contract_id", "is", null)
    .not("credit_letter_doc_type", "is", null);
  if (error) throw error;
  const map = new Map<string, string[]>();
  for (const r of (data ?? []) as { consortium_contract_id: string; credit_letter_doc_type: string }[]) {
    map.set(r.consortium_contract_id, [...(map.get(r.consortium_contract_id) ?? []), r.credit_letter_doc_type]);
  }
  return map;
}

export async function getOpenTransferContractIds(organizationId: string): Promise<Set<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("credit_letter_transfers")
    .select("contract_id, status")
    .eq("organization_id", organizationId)
    .in("status", Array.from(OPEN_TRANSFER_STATUSES));
  if (error) throw error;
  return new Set(((data ?? []) as { contract_id: string }[]).map((r) => r.contract_id));
}

export async function getCreditLetterPortfolio(organizationId: string): Promise<{ letters: CreditLetter[]; team: TeamMember[] }> {
  const [contracts, latest, team, docTypes, openTransfers] = await Promise.all([
    getConsortiumContracts(organizationId),
    getLatestStatements(organizationId),
    getTeamDirectory(organizationId),
    getDocTypesByContract(organizationId),
    getOpenTransferContractIds(organizationId),
  ]);
  const names = new Map(team.map((m) => [m.id, m.fullName]));
  return {
    letters: contracts.map((c) =>
      toCreditLetter(c, latest.get(c.id) ?? null, names, { docTypes: docTypes.get(c.id) ?? [], transferPending: openTransfers.has(c.id) }),
    ),
    team,
  };
}

/* ────────────────────────────────────────────────────────────────
 * Visão geral — tudo calculado dos registros reais
 * ──────────────────────────────────────────────────────────────── */

export type AttentionItem = {
  kind: "overdue" | "assembly" | "homologation" | "stalled_analysis" | "stale_financial" | "primo_role" | "transfer" | "documents";
  title: string;
  detail: string;
  href: string;
  severity: "critical" | "warning" | "info";
};

export type CreditLettersOverview = {
  letters: CreditLetter[];
  totals: {
    letters: number;
    clients: number;
    contractedCredit: number;
    updatedCredit: number;
    /** Quantas cartas vigentes têm extrato com valor atualizado (o total acima só soma essas). */
    updatedCreditCoverage: number;
    contemplated: number;
    notContemplated: number;
    creditInAnalysis: number;
    creditReleased: number;
    creditUsed: number;
    transfersPending: number;
    documentationIncomplete: number;
  };
  attention: AttentionItem[];
  charts: {
    byCategory: { name: string; total: number }[];
    byAdministrator: { name: string; total: number }[];
    byStatus: { name: string; total: number }[];
  };
};

const STALLED_ANALYSIS_DAYS = 15;
const UPCOMING_ASSEMBLY_DAYS = 30;

function countBy<T>(items: T[], key: (item: T) => string): { name: string; total: number }[] {
  const map = new Map<string, number>();
  for (const item of items) map.set(key(item), (map.get(key(item)) ?? 0) + 1);
  return Array.from(map.entries())
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total);
}

export async function getCreditLettersOverview(
  organizationId: string,
  statusLabel: (status: string) => string,
): Promise<CreditLettersOverview> {
  const supabase = await createClient();
  const today = todayInBrasilia();
  const [{ letters }, installments, assembliesRes, contemplationsRes, creditOpsRes] = await Promise.all([
    getCreditLetterPortfolio(organizationId),
    getConsortiumInstallments(organizationId),
    supabase
      .from("consortium_assemblies")
      .select("id, assembly_number, assembly_date, status, group:consortium_groups(group_code, administrator_name)")
      .eq("organization_id", organizationId)
      .gte("assembly_date", today)
      .not("status", "in", "(COMPLETED,LOCKED,RETIFIED)")
      .order("assembly_date")
      .limit(20),
    supabase
      .from("consortium_contemplations")
      .select("id, quota_number, assembly_id, status")
      .eq("organization_id", organizationId)
      .eq("status", "SELECTED"),
    supabase
      .from("consortium_credit_operations")
      .select("id, status, updated_at")
      .eq("organization_id", organizationId),
  ]);
  if (assembliesRes.error) throw assembliesRes.error;
  if (contemplationsRes.error) throw contemplationsRes.error;
  if (creditOpsRes.error) throw creditOpsRes.error;

  const current = letters.filter((l) => l.isCurrent);
  const creditOps = (creditOpsRes.data ?? []) as { id: string; status: string; updated_at: string }[];
  const withUpdated = current.filter((l) => l.latestStatement?.updatedCredit !== null && l.latestStatement !== null);

  const totals = {
    letters: current.length,
    clients: new Set(current.map((l) => l.clientId).filter(Boolean)).size,
    contractedCredit: current.reduce((s, l) => s + Number(l.creditAmount ?? 0), 0),
    updatedCredit: withUpdated.reduce((s, l) => s + Number(l.latestStatement?.updatedCredit ?? 0), 0),
    updatedCreditCoverage: withUpdated.length,
    contemplated: current.filter((l) => l.isContemplated).length,
    notContemplated: current.filter((l) => !l.isContemplated).length,
    creditInAnalysis: creditOps.filter((o) => o.status === "PENDING_DOCUMENTS" || o.status === "UNDER_ANALYSIS").length,
    creditReleased: creditOps.filter((o) => o.status === "APPROVED" || o.status === "AVAILABLE").length,
    creditUsed: creditOps.filter((o) => o.status === "PARTIALLY_USED" || o.status === "USED").length,
    transfersPending: current.filter((l) => l.transferPending).length,
    documentationIncomplete: current.filter((l) => l.documentationIncomplete).length,
  };

  const attention: AttentionItem[] = [];
  const byId = new Map(letters.map((l) => [l.id, l]));
  const overdueByContract = new Map<string, number>();
  for (const i of installments) {
    if (isEffectivelyOverdue(i)) overdueByContract.set(i.contractId, (overdueByContract.get(i.contractId) ?? 0) + 1);
  }
  for (const [contractId, n] of overdueByContract) {
    const l = byId.get(contractId);
    if (!l || !l.isCurrent) continue;
    attention.push({
      kind: "overdue",
      severity: "critical",
      title: `${n} ${n === 1 ? "parcela em atraso" : "parcelas em atraso"}`,
      detail: `${l.clientName ?? "Sem cliente"} · ${l.administratorName ?? "—"}${l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}`,
      href: `/cartas-de-credito/carteira/${contractId}`,
    });
  }
  for (const a of (assembliesRes.data ?? []) as unknown as {
    id: string; assembly_number: number; assembly_date: string; group: { group_code: string; administrator_name: string } | null;
  }[]) {
    const days = calendarDaysFromToday(a.assembly_date);
    if (days > UPCOMING_ASSEMBLY_DAYS) continue;
    attention.push({
      kind: "assembly",
      severity: "info",
      title: `Assembleia ${a.assembly_number} ${days === 0 ? "hoje" : `em ${days} ${days === 1 ? "dia" : "dias"}`}`,
      detail: a.group ? `${a.group.administrator_name} · Grupo ${a.group.group_code}` : "Grupo não informado",
      href: `/consorcios/motor/assembleias/${a.id}`,
    });
  }
  const waitingHomologation = (contemplationsRes.data ?? []) as { id: string; quota_number: number; assembly_id: string }[];
  if (waitingHomologation.length > 0) {
    attention.push({
      kind: "homologation",
      severity: "warning",
      title: `${waitingHomologation.length} ${waitingHomologation.length === 1 ? "contemplação aguardando" : "contemplações aguardando"} conclusão da conferência`,
      detail: `Cotas ${waitingHomologation.slice(0, 5).map((c) => c.quota_number).join(", ")}${waitingHomologation.length > 5 ? "…" : ""}`,
      href: `/consorcios/motor/assembleias/${waitingHomologation[0].assembly_id}`,
    });
  }
  for (const o of creditOps) {
    if (o.status !== "PENDING_DOCUMENTS" && o.status !== "UNDER_ANALYSIS") continue;
    const idle = -calendarDaysFromToday(o.updated_at);
    if (idle <= STALLED_ANALYSIS_DAYS) continue;
    attention.push({
      kind: "stalled_analysis",
      severity: "warning",
      title: `Análise de crédito parada há ${idle} dias`,
      detail: o.status === "PENDING_DOCUMENTS" ? "Aguardando documentos" : "Em análise",
      href: `/consorcios/motor/credito/${o.id}`,
    });
  }
  for (const l of current) {
    if (!l.financialDataStale) continue;
    attention.push({
      kind: "stale_financial",
      severity: "warning",
      title: l.latestStatement ? "Valores desatualizados" : "Sem extrato registrado",
      detail: `${l.clientName ?? "Sem cliente"} · ${l.administratorName ?? "—"}${
        l.latestStatement ? ` · último extrato de ${l.latestStatement.referenceDate.split("-").reverse().join("/")}` : ""
      }`,
      href: `/cartas-de-credito/extratos?carta=${l.id}`,
    });
  }
  for (const l of current.filter((x) => x.transferPending)) {
    attention.push({
      kind: "transfer",
      severity: "warning",
      title: "Transferência sem confirmação",
      detail: `${l.clientName ?? "Sem cliente"} · ${l.administratorName ?? "—"}${l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}`,
      href: `/cartas-de-credito/transferencias?carta=${l.id}`,
    });
  }
  const docsMissing = current.filter((l) => l.documentationIncomplete);
  if (docsMissing.length > 0) {
    attention.push({
      kind: "documents",
      severity: "warning",
      title: `Documentos pendentes em ${docsMissing.length} ${docsMissing.length === 1 ? "carta" : "cartas"}`,
      detail: docsMissing.slice(0, 3).map((l) => l.clientName ?? "Sem cliente").join(", ") + (docsMissing.length > 3 ? "…" : ""),
      href: `/cartas-de-credito/documentos?carta=${docsMissing[0].id}`,
    });
  }
  const roleToConfirm = current.filter((l) => l.primoRole === "TO_CONFIRM").length;
  if (roleToConfirm > 0) {
    attention.push({
      kind: "primo_role",
      severity: "info",
      title: `Papel da Primo Invest a confirmar em ${roleToConfirm} ${roleToConfirm === 1 ? "carta" : "cartas"}`,
      detail: "Informe em Editar operação, na ficha da carta, quando o enquadramento estiver definido.",
      href: "/cartas-de-credito/carteira",
    });
  }
  const order = { critical: 0, warning: 1, info: 2 };
  attention.sort((a, b) => order[a.severity] - order[b.severity]);

  return {
    letters,
    totals,
    attention,
    charts: {
      byCategory: countBy(current, (l) => l.consortiumType ?? "Não informado"),
      byAdministrator: countBy(current, (l) => l.administratorName ?? "Não informada"),
      byStatus: countBy(letters, (l) => statusLabel(l.status)),
    },
  };
}


/* ────────────────────────────────────────────────────────────────
 * Fase 3 — Administradoras e Nova Operação
 * ──────────────────────────────────────────────────────────────── */

export type Administrator = {
  id: string;
  name: string;
  legalName: string | null;
  cnpj: string | null;
  website: string | null;
  notes: string | null;
  status: string;
  origin: string;
  letterCount: number;
};

export async function getAdministrators(organizationId: string): Promise<Administrator[]> {
  const supabase = await createClient();
  const [admins, contracts] = await Promise.all([
    supabase
      .from("consortium_administrators")
      .select("id, name, legal_name, cnpj, website, notes, status, origin")
      .eq("organization_id", organizationId)
      .order("name"),
    supabase.from("consortium_contracts").select("administrator_id, status").eq("organization_id", organizationId),
  ]);
  if (admins.error) throw admins.error;
  if (contracts.error) throw contracts.error;
  const counts = new Map<string, number>();
  for (const c of (contracts.data ?? []) as { administrator_id: string | null; status: string }[]) {
    if (!c.administrator_id || NOT_CURRENT_STATUSES.has(c.status)) continue;
    counts.set(c.administrator_id, (counts.get(c.administrator_id) ?? 0) + 1);
  }
  return ((admins.data ?? []) as {
    id: string; name: string; legal_name: string | null; cnpj: string | null; website: string | null;
    notes: string | null; status: string; origin: string;
  }[]).map((a) => ({
    id: a.id, name: a.name, legalName: a.legal_name, cnpj: a.cnpj, website: a.website, notes: a.notes,
    status: a.status, origin: a.origin, letterCount: counts.get(a.id) ?? 0,
  }));
}

export type ClientOption = { id: string; fullName: string; document: string | null; status: string };

export async function getNewOperationOptions(organizationId: string): Promise<{
  clients: ClientOption[];
  administrators: Administrator[];
  team: TeamMember[];
}> {
  const supabase = await createClient();
  const [clientsRes, administrators, team] = await Promise.all([
    supabase.from("clients").select("id, full_name, document_number, status").eq("organization_id", organizationId).order("full_name"),
    getAdministrators(organizationId),
    getTeamDirectory(organizationId),
  ]);
  if (clientsRes.error) throw clientsRes.error;
  return {
    clients: ((clientsRes.data ?? []) as { id: string; full_name: string; document_number: string | null; status: string }[]).map((c) => ({
      id: c.id, fullName: c.full_name, document: c.document_number, status: c.status,
    })),
    administrators: administrators.filter((a) => a.status === "ACTIVE"),
    team,
  };
}

export type DocumentedContemplation = {
  id: string;
  contemplationDate: string;
  method: string;
  assemblyNumber: number | null;
  assemblyDate: string | null;
  minutesNumber: string | null;
  creditAtContemplation: number | null;
  updatedCredit: number | null;
  yieldsInformed: number | null;
  bidPaid: number | null;
  embeddedBid: number | null;
  outstandingBalance: number | null;
  remainingInstallments: number | null;
  source: string;
  contemplationStatus: string;
  transferStatus: string;
  usageStatus: string;
  verificationStatus: string;
  minutesDocumentId: string | null;
  administratorDeclarationDocumentId: string | null;
  statementDocumentId: string | null;
  transferApprovalDocumentId: string | null;
  guaranteesNotes: string | null;
  notes: string | null;
  createdAt: string;
};

export async function getDocumentedContemplation(organizationId: string, contractId: string): Promise<DocumentedContemplation | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("credit_letter_contemplations")
    .select(`id, contemplation_date, method, assembly_number, assembly_date, minutes_number, credit_at_contemplation,
      updated_credit, yields_informed, bid_paid, embedded_bid, outstanding_balance, remaining_installments, source,
      contemplation_status, transfer_status, usage_status, verification_status, minutes_document_id,
      administrator_declaration_document_id, statement_document_id, transfer_approval_document_id,
      guarantees_notes, notes, created_at`)
    .eq("organization_id", organizationId)
    .eq("contract_id", contractId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const r = data as Record<string, unknown>;
  const n = (k: string) => (r[k] === null || r[k] === undefined ? null : Number(r[k]));
  return {
    id: r.id as string,
    contemplationDate: r.contemplation_date as string,
    method: r.method as string,
    assemblyNumber: r.assembly_number as number | null,
    assemblyDate: r.assembly_date as string | null,
    minutesNumber: r.minutes_number as string | null,
    creditAtContemplation: n("credit_at_contemplation"),
    updatedCredit: n("updated_credit"),
    yieldsInformed: n("yields_informed"),
    bidPaid: n("bid_paid"),
    embeddedBid: n("embedded_bid"),
    outstandingBalance: n("outstanding_balance"),
    remainingInstallments: r.remaining_installments as number | null,
    source: r.source as string,
    contemplationStatus: r.contemplation_status as string,
    transferStatus: r.transfer_status as string,
    usageStatus: r.usage_status as string,
    verificationStatus: r.verification_status as string,
    minutesDocumentId: r.minutes_document_id as string | null,
    administratorDeclarationDocumentId: r.administrator_declaration_document_id as string | null,
    statementDocumentId: r.statement_document_id as string | null,
    transferApprovalDocumentId: r.transfer_approval_document_id as string | null,
    guaranteesNotes: r.guarantees_notes as string | null,
    notes: r.notes as string | null,
    createdAt: r.created_at as string,
  };
}


/* ────────────────────────────────────────────────────────────────
 * Fase 4 — Documentos e Transferências
 * ──────────────────────────────────────────────────────────────── */

export type CreditLetterDocument = {
  id: string;
  name: string;
  docType: string | null;
  clientVisible: boolean;
  status: string;
  createdAt: string;
  storagePath: string | null;
  mimeType: string | null;
  versionCount: number;
};

export async function getCreditLetterDocuments(organizationId: string, contractId: string): Promise<CreditLetterDocument[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, name, credit_letter_doc_type, client_visible, status, created_at, storage_path, document_type, document_versions(id)")
    .eq("organization_id", organizationId)
    .eq("consortium_contract_id", contractId)
    .neq("status", "deleted")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as {
    id: string; name: string; credit_letter_doc_type: string | null; client_visible: boolean; status: string;
    created_at: string; storage_path: string | null; document_type: string | null; document_versions: { id: string }[] | null;
  }[]).map((d) => ({
    id: d.id, name: d.name, docType: d.credit_letter_doc_type, clientVisible: d.client_visible, status: d.status,
    createdAt: d.created_at, storagePath: d.storage_path, mimeType: d.document_type, versionCount: d.document_versions?.length ?? 0,
  }));
}

export type CreditLetterTransfer = {
  id: string;
  contractId: string;
  status: string;
  fromClientId: string | null;
  fromClientName: string | null;
  fromHolderName: string | null;
  toClientId: string;
  toClientName: string | null;
  reason: string | null;
  administratorProtocol: string | null;
  approvalDocumentId: string | null;
  decisionNotes: string | null;
  requestedAt: string;
  confirmedAt: string | null;
  letterLabel: string;
};

export async function getTransfers(organizationId: string): Promise<CreditLetterTransfer[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("credit_letter_transfers")
    .select(`id, contract_id, status, from_client_id, from_holder_name, to_client_id, reason, administrator_protocol,
      approval_document_id, decision_notes, requested_at, confirmed_at,
      from_client:clients!credit_letter_transfers_from_client_id_fkey(full_name),
      to_client:clients!credit_letter_transfers_to_client_id_fkey(full_name),
      contract:consortium_contracts!credit_letter_transfers_contract_id_fkey(administrator_name, group_number, quota_number)`)
    .eq("organization_id", organizationId)
    .order("requested_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as {
    id: string; contract_id: string; status: string; from_client_id: string | null; from_holder_name: string | null;
    to_client_id: string; reason: string | null; administrator_protocol: string | null; approval_document_id: string | null;
    decision_notes: string | null; requested_at: string; confirmed_at: string | null;
    from_client: { full_name: string } | null; to_client: { full_name: string } | null;
    contract: { administrator_name: string | null; group_number: string | null; quota_number: string | null } | null;
  }[]).map((t) => ({
    id: t.id, contractId: t.contract_id, status: t.status, fromClientId: t.from_client_id,
    fromClientName: t.from_client?.full_name ?? null, fromHolderName: t.from_holder_name, toClientId: t.to_client_id,
    toClientName: t.to_client?.full_name ?? null, reason: t.reason, administratorProtocol: t.administrator_protocol,
    approvalDocumentId: t.approval_document_id, decisionNotes: t.decision_notes, requestedAt: t.requested_at,
    confirmedAt: t.confirmed_at,
    letterLabel: `${t.contract?.administrator_name ?? "—"}${t.contract?.group_number ? ` · Grupo ${t.contract.group_number}` : ""}${t.contract?.quota_number ? ` · Cota ${t.contract.quota_number}` : ""}`,
  }));
}


/** Documentos de aprovação de transferência (ativos) por carta — opções para confirmar a transferência. */
export async function getTransferApprovalDocuments(organizationId: string): Promise<Record<string, { id: string; name: string }[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, name, consortium_contract_id")
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .eq("credit_letter_doc_type", "TRANSFER_APPROVAL");
  if (error) throw error;
  const out: Record<string, { id: string; name: string }[]> = {};
  for (const d of (data ?? []) as { id: string; name: string; consortium_contract_id: string | null }[]) {
    if (!d.consortium_contract_id) continue;
    (out[d.consortium_contract_id] ??= []).push({ id: d.id, name: d.name });
  }
  return out;
}
