/**
 * Desempenho comercial (Etapa 5b) — funções puras. Datas "AAAA-MM-DD"
 * (já no horário de Brasília). Mês = "AAAA-MM".
 *
 * Quem recebe o crédito da venda: o RESPONSÁVEL da operação de carta.
 * Oportunidades e propostas contam para o assessor da oportunidade;
 * leads, para o responsável do lead.
 */

export type PerfOperation = { memberId: string | null; date: string; credit: number };
export type PerfOpportunity = { memberId: string | null; createdOn: string; closedOn: string | null; status: "open" | "won" | "lost" | string };
export type PerfProposal = { memberId: string | null; sentOn: string | null; decidedOn: string | null; status: string };
export type PerfLead = { memberId: string | null; createdOn: string; convertedOn: string | null };
export type PerfTarget = { memberId: string; month: string; credit: number; operations: number };

export type PerfData = {
  operations: PerfOperation[];
  opportunities: PerfOpportunity[];
  proposals: PerfProposal[];
  leads: PerfLead[];
  targets: PerfTarget[];
};

export type PerfSummary = {
  creditSold: number;
  operations: number;
  creditTarget: number;
  operationsTarget: number;
  /** % da meta de crédito (null sem meta). */
  creditPct: number | null;
  operationsPct: number | null;
  proposalsSent: number;
  proposalsAccepted: number;
  /** aceitas ÷ (aceitas + recusadas) decididas no mês, em % (null sem decisão). */
  acceptanceRate: number | null;
  opportunitiesCreated: number;
  opportunitiesWon: number;
  opportunitiesLost: number;
  /** ganhas ÷ (ganhas + perdidas) fechadas no mês, em %. */
  winRate: number | null;
  /** Dias médios entre criar e ganhar a oportunidade (ganhas no mês). */
  avgDaysToWin: number | null;
  leadsCreated: number;
  leadsConverted: number;
};

const ym = (d: string | null | undefined) => (d ? d.slice(0, 7) : "");
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
const r2 = (n: number) => Math.round(n * 100) / 100;

function days(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Resumo de um mês — de uma pessoa (memberId) ou da equipe (null). */
export function summarize(data: PerfData, month: string, memberId: string | null): PerfSummary {
  const mine = <T extends { memberId: string | null }>(xs: T[]) => (memberId ? xs.filter((x) => x.memberId === memberId) : xs);
  const ops = mine(data.operations).filter((o) => ym(o.date) === month);
  const targets = data.targets.filter((t) => t.month === month && (!memberId || t.memberId === memberId));
  const props = mine(data.proposals);
  const sent = props.filter((p) => ym(p.sentOn) === month).length;
  const decided = props.filter((p) => ym(p.decidedOn) === month && (p.status === "accepted" || p.status === "rejected"));
  const accepted = decided.filter((p) => p.status === "accepted").length;
  const opps = mine(data.opportunities);
  const closed = opps.filter((o) => ym(o.closedOn) === month && (o.status === "won" || o.status === "lost"));
  const won = closed.filter((o) => o.status === "won");
  const leads = mine(data.leads);
  const creditSold = r2(ops.reduce((s, o) => s + o.credit, 0));
  const creditTarget = r2(targets.reduce((s, t) => s + t.credit, 0));
  const operationsTarget = targets.reduce((s, t) => s + t.operations, 0);
  return {
    creditSold,
    operations: ops.length,
    creditTarget,
    operationsTarget,
    creditPct: pct(creditSold, creditTarget),
    operationsPct: pct(ops.length, operationsTarget),
    proposalsSent: sent,
    proposalsAccepted: accepted,
    acceptanceRate: pct(accepted, decided.length),
    opportunitiesCreated: opps.filter((o) => ym(o.createdOn) === month).length,
    opportunitiesWon: won.length,
    opportunitiesLost: closed.length - won.length,
    winRate: pct(won.length, closed.length),
    avgDaysToWin: won.length ? Math.round((won.reduce((s, o) => s + days(o.createdOn, o.closedOn!), 0) / won.length) * 10) / 10 : null,
    leadsCreated: leads.filter((l) => ym(l.createdOn) === month).length,
    leadsConverted: leads.filter((l) => ym(l.convertedOn) === month).length,
  };
}

export type MemberRow = PerfSummary & { memberId: string };

/** Uma linha por pessoa que tem meta ou algum movimento no mês, maior crédito primeiro. */
export function byMember(data: PerfData, month: string): MemberRow[] {
  const ids = new Set<string>();
  for (const t of data.targets) if (t.month === month) ids.add(t.memberId);
  for (const o of data.operations) if (o.memberId && ym(o.date) === month) ids.add(o.memberId);
  for (const o of data.opportunities) if (o.memberId && (ym(o.createdOn) === month || ym(o.closedOn) === month)) ids.add(o.memberId);
  for (const p of data.proposals) if (p.memberId && (ym(p.sentOn) === month || ym(p.decidedOn) === month)) ids.add(p.memberId);
  return [...ids]
    .map((id) => ({ memberId: id, ...summarize(data, month, id) }))
    .sort((a, b) => b.creditSold - a.creditSold || b.operations - a.operations);
}

/** Crédito vendido × meta, mês a mês. */
export function monthlyCredit(data: PerfData, months: string[], memberId: string | null): { key: string; credit: number; target: number }[] {
  return months.map((k) => {
    const s = summarize(data, k, memberId);
    return { key: k, credit: s.creditSold, target: s.creditTarget };
  });
}

/** Funil do mês: leads → oportunidades → propostas enviadas → aceitas → operações. */
export function funnel(s: PerfSummary): { name: string; total: number }[] {
  return [
    { name: "Leads novos", total: s.leadsCreated },
    { name: "Oportunidades abertas", total: s.opportunitiesCreated },
    { name: "Propostas enviadas", total: s.proposalsSent },
    { name: "Propostas aceitas", total: s.proposalsAccepted },
    { name: "Operações fechadas", total: s.operations },
  ];
}
