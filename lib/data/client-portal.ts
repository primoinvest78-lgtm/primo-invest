import { createClient } from "@/lib/supabase/server";
import { contemplationJourney, type JourneyResult } from "@/lib/utils/contemplation-journey";
import type { PortalInstallment } from "@/lib/utils/client-portal";
import { CONTEMPLATED_STATUSES } from "@/lib/utils/credit-letter-labels";

/**
 * Leituras da Área do Cliente. Tudo passa pelas funções portal_* do banco, que
 * conferem quem está logado e devolvem só as cartas dele e só campos liberados.
 */

export type PortalIdentity = { clientName: string; organizationName: string };

export async function getPortalIdentity(): Promise<PortalIdentity | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_whoami");
  if (error) throw error;
  if (!data) return null;
  const d = data as { client_name: string; organization_name: string };
  return { clientName: d.client_name, organizationName: d.organization_name };
}

type RawLetter = {
  id: string;
  category: string | null;
  status: string;
  group_number: string | null;
  quota_number: string | null;
  credit_amount: number | null;
  total_installments: number | null;
  contemplated_at: string | null;
  operation_type: string | null;
  administrator_name: string | null;
  latest_statement: { reference_date: string; updated_credit: number | null; outstanding_balance: number | null; source: string } | null;
  documented: {
    status: string; source: string; date: string; method: string; has_minutes: boolean; has_declaration: boolean;
    usage_status: string; transfer_status: string;
  } | null;
  engine: { status: string; lottery_verification: string | null } | null;
  credit: { status: string; net_available_credit: number; used_credit: number; remaining_credit: number } | null;
  open_transfer: { status: string } | null;
};

export type PortalLetter = {
  id: string;
  category: string | null;
  status: string;
  groupNumber: string | null;
  quotaNumber: string | null;
  creditAmount: number | null;
  totalInstallments: number | null;
  administratorName: string | null;
  contemplated: boolean;
  statement: { referenceDate: string; updatedCredit: number | null; outstandingBalance: number | null; source: string } | null;
  credit: { status: string; net: number; used: number; remaining: number } | null;
  openTransferStatus: string | null;
  journey: JourneyResult;
};

function toLetter(r: RawLetter): PortalLetter {
  const marked = CONTEMPLATED_STATUSES.has(r.status) || Boolean(r.contemplated_at);
  return {
    id: r.id,
    category: r.category,
    status: r.status,
    groupNumber: r.group_number,
    quotaNumber: r.quota_number,
    creditAmount: r.credit_amount === null ? null : Number(r.credit_amount),
    totalInstallments: r.total_installments,
    administratorName: r.administrator_name,
    contemplated: marked || Boolean(r.documented) || Boolean(r.engine),
    statement: r.latest_statement
      ? {
          referenceDate: r.latest_statement.reference_date,
          updatedCredit: r.latest_statement.updated_credit === null ? null : Number(r.latest_statement.updated_credit),
          outstandingBalance: r.latest_statement.outstanding_balance === null ? null : Number(r.latest_statement.outstanding_balance),
          source: r.latest_statement.source,
        }
      : null,
    credit: r.credit
      ? { status: r.credit.status, net: Number(r.credit.net_available_credit), used: Number(r.credit.used_credit), remaining: Number(r.credit.remaining_credit) }
      : null,
    openTransferStatus: r.open_transfer?.status ?? null,
    journey: contemplationJourney({
      engine: r.engine ? { lotterySource: null, lotteryVerification: r.engine.lottery_verification, contemplationStatus: r.engine.status } : null,
      documented: r.documented
        ? {
            source: r.documented.source,
            contemplationStatus: r.documented.status,
            hasMinutes: r.documented.has_minutes,
            hasDeclaration: r.documented.has_declaration,
            usageStatus: r.documented.usage_status,
          }
        : null,
      contractMarkedContemplated: marked,
      creditOperationStatus: r.credit?.status ?? null,
    }),
  };
}

export async function getPortalLetters(): Promise<PortalLetter[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_letters");
  if (error) throw error;
  return ((data ?? []) as RawLetter[]).map(toLetter);
}

export async function getPortalInstallments(contractId: string): Promise<PortalInstallment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_installments", { p_contract_id: contractId });
  if (error) throw error;
  return ((data ?? []) as { installment_number: number; due_date: string | null; amount: number; paid_amount: number | null; paid_at: string | null; status: string }[]).map((i) => ({
    installmentNumber: i.installment_number,
    dueDate: i.due_date,
    amount: Number(i.amount),
    paidAmount: i.paid_amount === null ? null : Number(i.paid_amount),
    paidAt: i.paid_at,
    status: i.status,
  }));
}

export type PortalDocument = { id: string; name: string; docType: string | null; createdAt: string };

export async function getPortalDocuments(contractId: string): Promise<PortalDocument[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_documents", { p_contract_id: contractId });
  if (error) throw error;
  return ((data ?? []) as { id: string; name: string; doc_type: string | null; created_at: string }[]).map((d) => ({
    id: d.id, name: d.name, docType: d.doc_type, createdAt: d.created_at,
  }));
}

/* ── Visão da equipe: quem tem acesso ─────────────────────────────── */

export type PortalAccessRow = {
  clientId: string;
  clientName: string;
  clientEmail: string | null;
  letters: number;
  access: {
    id: string; email: string; status: "ACTIVE" | "SUSPENDED"; grantedAt: string; suspendedAt: string | null;
    suspensionReason: string | null; lastAccessAt: string | null;
  } | null;
};

export async function getPortalAccessList(organizationId: string): Promise<PortalAccessRow[]> {
  const supabase = await createClient();
  const [contracts, access] = await Promise.all([
    supabase
      .from("consortium_contracts")
      .select("client_id, clients!consortium_contracts_client_id_fkey(id, full_name, email)")
      .eq("organization_id", organizationId)
      .neq("status", "cancelled"),
    supabase
      .from("client_portal_access")
      .select("id, client_id, email, status, granted_at, suspended_at, suspension_reason, last_access_at")
      .eq("organization_id", organizationId),
  ]);
  if (contracts.error) throw contracts.error;
  if (access.error) throw access.error;

  const byClient = new Map<string, PortalAccessRow>();
  for (const c of (contracts.data ?? []) as unknown as { client_id: string | null; clients: { id: string; full_name: string; email: string | null } | null }[]) {
    if (!c.client_id || !c.clients) continue;
    const row = byClient.get(c.client_id) ?? { clientId: c.client_id, clientName: c.clients.full_name, clientEmail: c.clients.email, letters: 0, access: null };
    row.letters += 1;
    byClient.set(c.client_id, row);
  }
  for (const a of (access.data ?? []) as { id: string; client_id: string; email: string; status: "ACTIVE" | "SUSPENDED"; granted_at: string; suspended_at: string | null; suspension_reason: string | null; last_access_at: string | null }[]) {
    const row = byClient.get(a.client_id);
    if (!row) continue;
    row.access = {
      id: a.id, email: a.email, status: a.status, grantedAt: a.granted_at, suspendedAt: a.suspended_at,
      suspensionReason: a.suspension_reason, lastAccessAt: a.last_access_at,
    };
  }
  return [...byClient.values()].sort((a, b) => a.clientName.localeCompare(b.clientName, "pt-BR"));
}

/* ── Etapa 7b: pendências e envios de documentos pelo cliente ─────── */

export type PortalRequest = { id: string; title: string; description: string | null; dueDate: string | null; status: string; category: string | null };
export type PortalSubmission = {
  id: string; title: string; fileName: string; status: "pending" | "accepted" | "rejected"; reviewNote: string | null;
  createdAt: string; requestId: string | null; contractId: string | null;
};

/** Pasta onde o cliente logado pode gravar ("<instituição>/portal/<cliente>/"); null sem acesso ativo. */
export async function getPortalUploadPrefix(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_upload_prefix");
  if (error) return null;
  return (data as string | null) ?? null;
}

export async function getPortalRequests(): Promise<PortalRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_document_requests");
  if (error) return [];
  return ((data ?? []) as { id: string; title: string; description: string | null; due_date: string | null; status: string; category: string | null }[]).map((r) => ({
    id: r.id, title: r.title, description: r.description, dueDate: r.due_date, status: r.status, category: r.category,
  }));
}

export async function getPortalSubmissions(): Promise<PortalSubmission[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_my_submissions");
  if (error) return [];
  return ((data ?? []) as { id: string; title: string; file_name: string; status: PortalSubmission["status"]; review_note: string | null; created_at: string; request_id: string | null; contract_id: string | null }[]).map((s) => ({
    id: s.id, title: s.title, fileName: s.file_name, status: s.status, reviewNote: s.review_note, createdAt: s.created_at,
    requestId: s.request_id, contractId: s.contract_id,
  }));
}

/* Visão da equipe: envios dos clientes para conferir. */
export type StaffSubmission = PortalSubmission & { clientId: string; clientName: string; fileSize: number | null; mimeType: string | null; reviewedAt: string | null };

export async function getClientSubmissions(organizationId: string): Promise<StaffSubmission[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_document_submissions")
    .select("id, client_id, contract_id, request_id, title, file_name, mime_type, file_size, status, review_note, reviewed_at, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(100);
  // Sem a migração aplicada a tabela não existe: a tela segue sem a seção.
  if (error) return [];
  const rows = (data ?? []) as { id: string; client_id: string; contract_id: string | null; request_id: string | null; title: string; file_name: string; mime_type: string | null; file_size: number | null; status: PortalSubmission["status"]; review_note: string | null; reviewed_at: string | null; created_at: string }[];
  const ids = [...new Set(rows.map((r) => r.client_id))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: cl } = await supabase.from("clients").select("id, full_name").in("id", ids);
    for (const c of (cl ?? []) as { id: string; full_name: string }[]) names.set(c.id, c.full_name);
  }
  return rows.map((r) => ({
    id: r.id, title: r.title, fileName: r.file_name, status: r.status, reviewNote: r.review_note, createdAt: r.created_at,
    requestId: r.request_id, contractId: r.contract_id, clientId: r.client_id, clientName: names.get(r.client_id) ?? "Cliente",
    fileSize: r.file_size === null ? null : Number(r.file_size), mimeType: r.mime_type, reviewedAt: r.reviewed_at,
  }));
}
