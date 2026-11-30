/**
 * "Meu dia" (Etapa 7a) — prioridades de UMA pessoa, por regras claras
 * (sem inteligência artificial): cada item diz o motivo e leva à tela de
 * origem. Datas "AAAA-MM-DD" (Brasília). Quanto maior a nota, mais acima.
 */

export type MyDayKind = "task" | "installment" | "proposal" | "opportunity" | "lead" | "client" | "risk";

export type MyDayItem = {
  id: string;
  kind: MyDayKind;
  title: string;
  reason: string;
  href: string;
  /** 0–100: atraso e valor pesam mais. */
  score: number;
};

export type MyDayInput = {
  today: string;
  tasks: { id: string; title: string; dueDate: string | null; priority: string }[];
  installments: { id: string; contractId: string; clientName: string; number: number; dueDate: string; amount: number }[];
  proposals: { id: string; number: string; opportunityId: string; clientName: string; sentOn: string; amount: number }[];
  opportunities: { id: string; title: string; expectedClose: string | null; updatedOn: string; value: number | null }[];
  leads: { id: string; name: string; createdOn: string; status: string }[];
  clientsNoContact: { id: string; name: string; lastContact: string | null; createdOn: string }[];
  riskExpired: { clientId: string; clientName: string; validUntil: string }[];
};

export const MY_DAY_LABEL: Record<MyDayKind, string> = {
  task: "Tarefa",
  installment: "Parcela de cliente",
  proposal: "Proposta",
  opportunity: "Oportunidade",
  lead: "Lead",
  client: "Cliente",
  risk: "Perfil de risco",
};

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

const fmt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

/** Regras: prazos (dias) a partir dos quais algo entra no "Meu dia". */
export const MY_DAY_RULES = {
  proposalWaitingDays: 7,
  opportunityStaleDays: 14,
  newLeadDays: 2,
  clientNoContactDays: 60,
};

export function buildMyDay(input: MyDayInput, limit = 12): { items: MyDayItem[]; total: number; byKind: Record<MyDayKind, number> } {
  const t = input.today;
  const items: MyDayItem[] = [];

  for (const k of input.tasks) {
    if (!k.dueDate || k.dueDate > t) continue;
    const late = daysBetween(k.dueDate, t);
    const urgent = k.priority === "urgent" || k.priority === "high";
    items.push({
      id: `task-${k.id}`,
      kind: "task",
      title: k.title,
      reason: late > 0 ? `Atrasada há ${dias(late)}` : "Vence hoje",
      href: "/tarefas",
      score: clamp((late > 0 ? 70 + late * 2 : 60) + (urgent ? 10 : 0)),
    });
  }

  for (const i of input.installments) {
    if (i.dueDate > t) continue;
    const late = daysBetween(i.dueDate, t);
    items.push({
      id: `inst-${i.id}`,
      kind: "installment",
      title: `${i.clientName} — parcela ${i.number}`,
      reason: late > 0 ? `Em atraso há ${dias(late)} · ${brl(i.amount)}` : `Vence hoje · ${brl(i.amount)}`,
      href: `/cartas-de-credito/carteira/${i.contractId}`,
      score: clamp(75 + late * 2),
    });
  }

  for (const p of input.proposals) {
    const wait = daysBetween(p.sentOn, t);
    if (wait < MY_DAY_RULES.proposalWaitingDays) continue;
    items.push({
      id: `prop-${p.id}`,
      kind: "proposal",
      title: `${p.number} — ${p.clientName}`,
      reason: `Enviada há ${dias(wait)} sem resposta · ${brl(p.amount)}`,
      href: `/oportunidades/${p.opportunityId}`,
      score: clamp(55 + wait),
    });
  }

  for (const o of input.opportunities) {
    const overdue = o.expectedClose && o.expectedClose < t ? daysBetween(o.expectedClose, t) : 0;
    const stale = daysBetween(o.updatedOn, t);
    if (!overdue && stale < MY_DAY_RULES.opportunityStaleDays) continue;
    items.push({
      id: `opp-${o.id}`,
      kind: "opportunity",
      title: o.title,
      reason: overdue ? `Previsão de fechamento passou há ${dias(overdue)}` : `Parada há ${dias(stale)} sem movimento`,
      href: `/oportunidades/${o.id}`,
      score: clamp((overdue ? 50 + overdue : 40 + stale / 2) + (o.value && o.value >= 100000 ? 10 : 0)),
    });
  }

  for (const l of input.leads) {
    const age = daysBetween(l.createdOn, t);
    if (l.status !== "Novo" || age < MY_DAY_RULES.newLeadDays) continue;
    items.push({ id: `lead-${l.id}`, kind: "lead", title: l.name, reason: `Lead novo sem contato há ${dias(age)}`, href: `/leads/${l.id}`, score: clamp(45 + age * 2) });
  }

  for (const c of input.clientsNoContact) {
    const since = daysBetween(c.lastContact ?? c.createdOn, t);
    if (since < MY_DAY_RULES.clientNoContactDays) continue;
    items.push({
      id: `cli-${c.id}`,
      kind: "client",
      title: c.name,
      reason: c.lastContact ? `Sem contato há ${dias(since)}` : `Nenhum contato registrado (cliente há ${dias(since)})`,
      href: `/clientes/${c.id}`,
      score: clamp(30 + since / 10),
    });
  }

  for (const r of input.riskExpired) {
    if (r.validUntil >= t) continue;
    items.push({ id: `risk-${r.clientId}`, kind: "risk", title: r.clientName, reason: `Perfil de risco vencido em ${fmt(r.validUntil)}`, href: `/clientes/${r.clientId}`, score: 35 });
  }

  items.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "pt-BR"));
  const byKind = { task: 0, installment: 0, proposal: 0, opportunity: 0, lead: 0, client: 0, risk: 0 } as Record<MyDayKind, number>;
  for (const i of items) byKind[i.kind] += 1;
  return { items: items.slice(0, limit), total: items.length, byKind };
}
