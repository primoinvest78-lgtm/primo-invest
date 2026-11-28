import { listCreditOperations, type CreditOperation } from "@/lib/data/consortium-credit";
import { getCreditLetterPortfolio, type CreditLetter } from "@/lib/data/credit-letters";
import { createClient } from "@/lib/supabase/server";

/**
 * Pós-Contemplação das cartas (especificação §8–§9). Reaproveita o pós-contemplação
 * do motor (consortium_credit_operations e suas regras) — aqui só se organiza a visão
 * por carta e se abre o acompanhamento a partir da contemplação documentada.
 */

export type ReadyContemplation = {
  contemplationId: string;
  letter: CreditLetter;
  contemplationDate: string;
  creditAtContemplation: number | null;
  updatedCredit: number | null;
  embeddedBid: number | null;
  transferStatus: string;
};

export type WaitingContemplation = {
  letter: CreditLetter;
  contemplationStatus: string;
  hasMinutes: boolean;
  hasDeclaration: boolean;
};

export type EngineWithoutCredit = { letter: CreditLetter; contemplationId: string; assemblyId: string; quotaNumber: number };

export type TrackedCredit = {
  operation: CreditOperation;
  letter: CreditLetter | null;
  origin: "ENGINE" | "DOCUMENTED";
  pendingRequirements: number;
  pendingGuarantees: number;
  transferStatus: string | null;
};

export async function getPostContemplation(organizationId: string): Promise<{
  ready: ReadyContemplation[];
  waiting: WaitingContemplation[];
  engineWithoutCredit: EngineWithoutCredit[];
  tracked: TrackedCredit[];
}> {
  const supabase = await createClient();
  const [{ letters }, operations, documented, reqs, guars, engineConts, quotas] = await Promise.all([
    getCreditLetterPortfolio(organizationId),
    listCreditOperations(organizationId),
    supabase
      .from("credit_letter_contemplations")
      .select("id, contract_id, contemplation_date, credit_at_contemplation, updated_credit, embedded_bid, contemplation_status, transfer_status, minutes_document_id, administrator_declaration_document_id")
      .eq("organization_id", organizationId),
    supabase.from("consortium_credit_requirements").select("credit_operation_id, classification, applies, status").eq("organization_id", organizationId),
    supabase.from("consortium_guarantees").select("credit_operation_id, required, status").eq("organization_id", organizationId),
    supabase.from("consortium_contemplations").select("id, assembly_id, quota_id, quota_number").eq("organization_id", organizationId).eq("status", "HOMOLOGATED"),
    supabase.from("consortium_quotas").select("id, contract_id").eq("organization_id", organizationId).not("contract_id", "is", null),
  ]);
  for (const r of [documented, reqs, guars, engineConts, quotas]) if (r.error) throw r.error;

  const letterById = new Map(letters.map((l) => [l.id, l]));
  type Doc = {
    id: string; contract_id: string; contemplation_date: string; credit_at_contemplation: number | null; updated_credit: number | null;
    embedded_bid: number | null; contemplation_status: string; transfer_status: string; minutes_document_id: string | null;
    administrator_declaration_document_id: string | null;
  };
  const docs = (documented.data ?? []) as Doc[];
  const docById = new Map(docs.map((d) => [d.id, d]));
  const openedDocumented = new Set(operations.map((o) => o.creditLetterContemplationId).filter(Boolean));
  const openedEngine = new Set(operations.map((o) => o.contemplationId).filter(Boolean));
  const num = (v: number | null) => (v === null ? null : Number(v));

  const ready: ReadyContemplation[] = [];
  const waiting: WaitingContemplation[] = [];
  for (const d of docs) {
    const letter = letterById.get(d.contract_id);
    if (!letter || openedDocumented.has(d.id)) continue;
    if (d.contemplation_status === "CONFIRMED_BY_ADMINISTRATOR") {
      ready.push({
        contemplationId: d.id, letter, contemplationDate: d.contemplation_date,
        creditAtContemplation: num(d.credit_at_contemplation), updatedCredit: num(d.updated_credit), embeddedBid: num(d.embedded_bid),
        transferStatus: d.transfer_status,
      });
    } else {
      waiting.push({
        letter, contemplationStatus: d.contemplation_status,
        hasMinutes: Boolean(d.minutes_document_id), hasDeclaration: Boolean(d.administrator_declaration_document_id),
      });
    }
  }

  const contractByQuota = new Map(((quotas.data ?? []) as { id: string; contract_id: string }[]).map((q) => [q.id, q.contract_id]));
  const engineWithoutCredit: EngineWithoutCredit[] = [];
  for (const c of (engineConts.data ?? []) as { id: string; assembly_id: string; quota_id: string | null; quota_number: number }[]) {
    const letter = c.quota_id ? letterById.get(contractByQuota.get(c.quota_id) ?? "") : undefined;
    if (letter && !openedEngine.has(c.id)) engineWithoutCredit.push({ letter, contemplationId: c.id, assemblyId: c.assembly_id, quotaNumber: c.quota_number });
  }

  const reqRows = (reqs.data ?? []) as { credit_operation_id: string; classification: string; applies: boolean; status: string }[];
  const guarRows = (guars.data ?? []) as { credit_operation_id: string; required: boolean; status: string }[];
  const tracked: TrackedCredit[] = operations
    .filter((o) => o.contractId && letterById.has(o.contractId))
    .map((o) => ({
      operation: o,
      letter: o.contractId ? letterById.get(o.contractId) ?? null : null,
      origin: o.creditLetterContemplationId ? "DOCUMENTED" : "ENGINE",
      pendingRequirements: reqRows.filter((r) => r.credit_operation_id === o.id && ["MANDATORY", "CONDITIONAL"].includes(r.classification) && r.applies && !["APPROVED", "WAIVED"].includes(r.status)).length,
      pendingGuarantees: guarRows.filter((g) => g.credit_operation_id === o.id && g.required && g.status !== "APPROVED").length,
      transferStatus: o.creditLetterContemplationId ? docById.get(o.creditLetterContemplationId)?.transfer_status ?? null : null,
    }));

  return { ready, waiting, engineWithoutCredit, tracked };
}
