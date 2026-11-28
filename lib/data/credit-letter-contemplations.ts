import { getCreditLetterPortfolio, type CreditLetter } from "@/lib/data/credit-letters";
import { listAssemblies, listEngineGroups, listLotteryResults, type EngineAssembly } from "@/lib/data/consortium-engine";
import { createClient } from "@/lib/supabase/server";
import { SOURCE_LABEL } from "@/lib/consortium-engine/labels";
import { contemplationJourney, type JourneyResult } from "@/lib/utils/contemplation-journey";
import { calendarDaysFromToday } from "@/lib/utils/date-br";

/**
 * Acompanhamento de assembleias e contemplações (especificação §8). Só LÊ o motor de
 * apuração existente e as contemplações documentadas pela administradora — não há
 * segundo motor nem sorteio gerado aqui.
 */

type QuotaRow = { id: string; group_id: string; quota_number: number; contract_id: string | null; status: string; payment_status: string; contemplated_at: string | null };
type ContemplationRow = { id: string; assembly_id: string; quota_id: string | null; quota_number: number; method: string; status: string; homologated_at: string | null; created_at: string };
type CreditOpRow = { id: string; contract_id: string | null; quota_id: string | null; contemplation_id: string; status: string; updated_at: string };
type DocumentedRow = {
  contract_id: string; source: string; contemplation_status: string; minutes_document_id: string | null;
  administrator_declaration_document_id: string | null; usage_status: string; method: string;
  contemplation_date: string; assembly_number: number | null; created_at: string;
};

async function loadEngineRows(organizationId: string) {
  const supabase = await createClient();
  const [quotas, contemplations, creditOps, documented] = await Promise.all([
    supabase.from("consortium_quotas").select("id, group_id, quota_number, contract_id, status, payment_status, contemplated_at").eq("organization_id", organizationId),
    supabase.from("consortium_contemplations").select("id, assembly_id, quota_id, quota_number, method, status, homologated_at, created_at").eq("organization_id", organizationId),
    supabase.from("consortium_credit_operations").select("id, contract_id, quota_id, contemplation_id, status, updated_at").eq("organization_id", organizationId),
    supabase.from("credit_letter_contemplations").select(`contract_id, source, contemplation_status, minutes_document_id,
      administrator_declaration_document_id, usage_status, method, contemplation_date, assembly_number, created_at`).eq("organization_id", organizationId),
  ]);
  for (const r of [quotas, contemplations, creditOps, documented]) if (r.error) throw r.error;
  return {
    quotas: (quotas.data ?? []) as QuotaRow[],
    contemplations: (contemplations.data ?? []) as ContemplationRow[],
    creditOps: (creditOps.data ?? []) as CreditOpRow[],
    documented: (documented.data ?? []) as DocumentedRow[],
  };
}

const BID_METHODS = new Set(["FREE_BID", "FIXED_BID", "EMBEDDED_BID"]);

/* ── Assembleias ───────────────────────────────────────────────────── */

export type AssemblyTrackingRow = EngineAssembly & {
  groupCode: string;
  administratorName: string;
  totalQuotas: number;
  delinquentQuotas: number;
  /** Cotas ativas, em dia e não contempladas pelo cadastro (a elegibilidade oficial é a congelada no motor). */
  apparentlyEligible: number;
  drawContemplations: number;
  bidContemplations: number;
  homologatedContemplations: number;
  lottery: {
    source: string;
    contest: string;
    verification: string;
    origin: string;
    sourceReference: string | null;
    retrievedAt: string | null;
    hasEvidence: boolean;
  } | null;
  daysFromToday: number;
};

export async function getAssemblyTracking(organizationId: string): Promise<{
  assemblies: AssemblyTrackingRow[];
  next: AssemblyTrackingRow | null;
  last: AssemblyTrackingRow | null;
}> {
  const [assemblies, groups, lottery, rows] = await Promise.all([
    listAssemblies(organizationId),
    listEngineGroups(organizationId),
    listLotteryResults(organizationId),
    loadEngineRows(organizationId),
  ]);
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const lotteryById = new Map(lottery.map((l) => [l.id, l]));
  const supabase = await createClient();
  const { data: lotteryMeta, error } = await supabase
    .from("consortium_lottery_results")
    .select("id, origin, evidence_document_id")
    .eq("organization_id", organizationId);
  if (error) throw error;
  const metaById = new Map(((lotteryMeta ?? []) as { id: string; origin: string; evidence_document_id: string | null }[]).map((m) => [m.id, m]));

  const out: AssemblyTrackingRow[] = assemblies.map((a) => {
    const group = groupById.get(a.groupId);
    const quotas = rows.quotas.filter((q) => q.group_id === a.groupId);
    const cont = rows.contemplations.filter((c) => c.assembly_id === a.id && !["CANCELLED", "RETIRED"].includes(c.status));
    const lot = a.lotteryResultId ? lotteryById.get(a.lotteryResultId) : undefined;
    const meta = a.lotteryResultId ? metaById.get(a.lotteryResultId) : undefined;
    return {
      ...a,
      groupCode: group?.groupCode ?? "—",
      administratorName: group?.administratorName ?? "—",
      totalQuotas: group?.quotaCount ?? quotas.length,
      delinquentQuotas: quotas.filter((q) => q.payment_status === "DELINQUENT").length,
      apparentlyEligible: quotas.filter((q) => q.status === "ACTIVE" && q.payment_status !== "DELINQUENT" && !q.contemplated_at).length,
      drawContemplations: cont.filter((c) => c.method === "DRAW").length,
      bidContemplations: cont.filter((c) => BID_METHODS.has(c.method)).length,
      homologatedContemplations: cont.filter((c) => c.status === "HOMOLOGATED").length,
      lottery: lot
        ? {
            source: SOURCE_LABEL[lot.source] ?? lot.source,
            contest: lot.contestNumber,
            verification: lot.verificationStatus,
            origin: meta?.origin ?? "MANUAL",
            sourceReference: lot.sourceReference,
            retrievedAt: lot.retrievedAt,
            hasEvidence: Boolean(meta?.evidence_document_id),
          }
        : null,
      daysFromToday: calendarDaysFromToday(a.assemblyDate),
    };
  });
  out.sort((x, y) => y.assemblyDate.localeCompare(x.assemblyDate));
  const upcoming = out.filter((a) => a.daysFromToday >= 0 && !["COMPLETED", "LOCKED", "RETIFIED"].includes(a.status));
  const past = out.filter((a) => a.daysFromToday < 0 || ["COMPLETED", "LOCKED", "RETIFIED"].includes(a.status));
  return {
    assemblies: out,
    next: upcoming.sort((x, y) => x.assemblyDate.localeCompare(y.assemblyDate))[0] ?? null,
    last: past[0] ?? null,
  };
}

/* ── Contemplações por carta ───────────────────────────────────────── */

export type ContemplationTrackingRow = {
  letter: CreditLetter;
  journey: JourneyResult;
  engine: { assemblyId: string; assemblyNumber: number | null; assemblyDate: string | null; method: string; status: string; groupCode: string } | null;
  documented: { method: string; contemplationDate: string; assemblyNumber: number | null; status: string } | null;
  creditOperationId: string | null;
};

export async function getContemplationTracking(organizationId: string): Promise<ContemplationTrackingRow[]> {
  const [{ letters }, rows, assemblies, groups, lottery] = await Promise.all([
    getCreditLetterPortfolio(organizationId),
    loadEngineRows(organizationId),
    listAssemblies(organizationId),
    listEngineGroups(organizationId),
    listLotteryResults(organizationId),
  ]);
  const assemblyById = new Map(assemblies.map((a) => [a.id, a]));
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const lotteryById = new Map(lottery.map((l) => [l.id, l]));
  const quotaById = new Map(rows.quotas.map((q) => [q.id, q]));

  return letters.map((letter) => {
    const engineCont = rows.contemplations
      .filter((c) => c.quota_id && quotaById.get(c.quota_id)?.contract_id === letter.id)
      .sort((a, b) => (["CANCELLED", "RETIRED"].includes(a.status) ? 1 : 0) - (["CANCELLED", "RETIRED"].includes(b.status) ? 1 : 0) || b.created_at.localeCompare(a.created_at))[0];
    const assembly = engineCont ? assemblyById.get(engineCont.assembly_id) : undefined;
    const lot = assembly?.lotteryResultId ? lotteryById.get(assembly.lotteryResultId) : undefined;
    const doc = rows.documented.find((d) => d.contract_id === letter.id) ?? null;
    const op = rows.creditOps
      .filter((o) => o.contract_id === letter.id || (engineCont && o.contemplation_id === engineCont.id))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];

    const journey = contemplationJourney({
      engine: engineCont
        ? { lotterySource: lot ? SOURCE_LABEL[lot.source] ?? lot.source : null, lotteryVerification: lot?.verificationStatus ?? null, contemplationStatus: engineCont.status }
        : null,
      documented: doc
        ? {
            source: doc.source,
            contemplationStatus: doc.contemplation_status,
            hasMinutes: Boolean(doc.minutes_document_id),
            hasDeclaration: Boolean(doc.administrator_declaration_document_id),
            usageStatus: doc.usage_status,
          }
        : null,
      contractMarkedContemplated: letter.isContemplated,
      creditOperationStatus: op?.status ?? null,
    });

    return {
      letter,
      journey,
      engine: engineCont
        ? {
            assemblyId: engineCont.assembly_id,
            assemblyNumber: assembly?.assemblyNumber ?? null,
            assemblyDate: assembly?.assemblyDate ?? null,
            method: engineCont.method,
            status: engineCont.status,
            groupCode: assembly ? groupById.get(assembly.groupId)?.groupCode ?? "—" : "—",
          }
        : null,
      documented: doc ? { method: doc.method, contemplationDate: doc.contemplation_date, assemblyNumber: doc.assembly_number, status: doc.contemplation_status } : null,
      creditOperationId: op?.id ?? null,
    };
  });
}

/* ── Grupos e cotas ────────────────────────────────────────────────── */

export type GroupTrackingRow = {
  id: string;
  groupCode: string;
  administratorName: string;
  productType: string | null;
  status: string;
  quotaCount: number;
  registeredQuotas: number;
  linkedLetters: number;
  delinquent: number;
  contemplated: number;
  termMonths: number | null;
  regulationReference: string | null;
};

export async function getGroupTracking(organizationId: string): Promise<GroupTrackingRow[]> {
  const [groups, rows] = await Promise.all([listEngineGroups(organizationId), loadEngineRows(organizationId)]);
  return groups.map((g) => {
    const quotas = rows.quotas.filter((q) => q.group_id === g.id);
    return {
      id: g.id,
      groupCode: g.groupCode,
      administratorName: g.administratorName,
      productType: g.productType,
      status: g.status,
      quotaCount: g.quotaCount,
      registeredQuotas: quotas.length,
      linkedLetters: quotas.filter((q) => q.contract_id).length,
      delinquent: quotas.filter((q) => q.payment_status === "DELINQUENT").length,
      contemplated: quotas.filter((q) => q.contemplated_at).length,
      termMonths: g.termMonths,
      regulationReference: g.regulationReference,
    };
  });
}
