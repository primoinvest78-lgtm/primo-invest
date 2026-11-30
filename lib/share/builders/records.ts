import type { ConsortiumContract } from "@/lib/data/consortiums";
import type { LeadProfile } from "@/lib/data/leads";
import type { OpportunityProfile } from "@/lib/data/opportunities";
import type { AccountDetail, GoalDetail, LiabilityDetail } from "@/lib/data/wealth";
import { maskDocument, type ShareContent } from "@/lib/share/engine";
import { contractStatusLabel } from "@/lib/utils/consortium-helpers";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

/**
 * Conteúdo do Compartilhar nas fichas de registro (Etapa 6c — etapas 2 a 4
 * do plano do Compartilhar). Mesma regra do cliente: nada interno sai
 * (notas, tarefas, contatos, anexos); CPF/CNPJ mascarado; o link exige login.
 */

const money = (v: number | null | undefined) => (v === null || v === undefined ? "—" : formatCurrencyBRL(v));
const now = () => new Date().toISOString();

/** Carta de crédito / contrato de consórcio (mesmo registro). */
export function buildContractShareContent(c: ConsortiumContract, module: "cartas_de_credito" | "consorcios", path: string): ShareContent {
  const label = `Grupo ${c.groupNumber ?? "?"} · cota ${c.quotaNumber ?? "?"}`;
  return {
    module,
    recordType: module === "consorcios" ? "contrato" : "carta",
    recordId: c.id,
    recordLabel: label,
    title: `Carta de crédito — ${label}`,
    subtitle: c.clientName,
    highlights: [
      { label: "Crédito contratado", value: money(c.creditAmount) },
      { label: "Parcela", value: money(c.installmentAmount) },
      { label: "Parcelas pagas", value: `${c.paidInstallments} de ${c.totalInstallments}` },
      { label: "Situação", value: contractStatusLabel(c.status) },
    ],
    sections: [
      {
        title: "Dados da carta",
        lines: [
          { label: "Titular", value: c.clientName ?? "—" },
          ...(c.clientDocument ? [{ label: "Documento do titular", value: maskDocument(c.clientDocument) }] : []),
          { label: "Administradora", value: c.administratorName ?? "—" },
          { label: "Grupo e cota", value: label },
          ...(c.contractNumber ? [{ label: "Contrato", value: c.contractNumber }] : []),
          { label: "Tipo de consórcio", value: c.consortiumType ?? "—" },
          ...(c.assetDescription ? [{ label: "Bem de referência", value: c.assetDescription }] : []),
          ...(c.startDate ? [{ label: "Adesão", value: formatDate(c.startDate) }] : []),
          ...(c.contemplatedAt ? [{ label: "Contemplada em", value: formatDate(c.contemplatedAt) }] : []),
        ],
        note: "Valores conforme o último registro na Primo Invest. Para valores atualizados, vale o extrato da administradora.",
      },
    ],
    generatedAt: now(),
    path,
  };
}

export function buildAccountShareContent(a: AccountDetail): ShareContent {
  const total = a.holdings.reduce((s, h) => s + Number(h.valuation ?? 0), 0);
  return {
    module: "patrimonio",
    recordType: "conta",
    recordId: a.id,
    recordLabel: a.accountName ?? "Conta",
    title: `Conta — ${a.accountName ?? "Conta"}`,
    subtitle: [a.institutionName, a.clientName].filter(Boolean).join(" · ") || null,
    highlights: [
      { label: "Saldo", value: formatCurrencyBRL(total) },
      { label: "Posições", value: String(a.holdings.length) },
      { label: "Instituição", value: a.institutionName ?? "—" },
    ],
    sections: [
      {
        title: "Posições",
        table: {
          columns: ["Produto", "Tipo", "Valor"],
          rows: a.holdings.map((h) => [h.productName ?? "Produto", h.productType ?? "—", money(h.valuation)]),
        },
      },
    ],
    generatedAt: now(),
    path: `/patrimonio/contas/${a.id}`,
  };
}

const LIAB_STATUS: Record<string, string> = { active: "Ativo", paid: "Quitado", cancelled: "Cancelado" };

export function buildLiabilityShareContent(l: LiabilityDetail): ShareContent {
  return {
    module: "patrimonio",
    recordType: "passivo",
    recordId: l.id,
    recordLabel: l.name,
    title: `Passivo — ${l.name}`,
    subtitle: l.clientName,
    highlights: [
      { label: "Saldo devedor", value: money(l.outstandingAmount) },
      { label: "Parcela mensal", value: money(l.monthlyPayment) },
      { label: "Vencimento final", value: l.maturityDate ? formatDate(l.maturityDate) : "—" },
    ],
    sections: [
      {
        title: "Dados do passivo",
        lines: [
          { label: "Tipo", value: l.liabilityType ?? "—" },
          { label: "Taxa de juros", value: l.interestRate === null ? "—" : `${l.interestRate.toLocaleString("pt-BR")}% a.m.` },
          { label: "Situação", value: LIAB_STATUS[l.status] ?? l.status },
        ],
      },
    ],
    generatedAt: now(),
    path: `/patrimonio/passivos/${l.id}`,
  };
}

export function buildGoalShareContent(g: GoalDetail): ShareContent {
  const pct = g.targetAmount ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : null;
  return {
    module: "patrimonio",
    recordType: "meta",
    recordId: g.id,
    recordLabel: g.name,
    title: `Meta — ${g.name}`,
    subtitle: g.clientName,
    highlights: [
      { label: "Objetivo", value: money(g.targetAmount) },
      { label: "Acumulado", value: formatCurrencyBRL(g.currentAmount) },
      { label: "Progresso", value: pct === null ? "—" : `${pct}%` },
      { label: "Prazo", value: g.targetDate ? formatDate(g.targetDate) : "Sem prazo" },
    ],
    sections: [{ title: "Dados da meta", lines: [{ label: "Tipo", value: g.goalType ?? "—" }] }],
    generatedAt: now(),
    path: `/patrimonio/metas/${g.id}`,
  };
}

export function buildLeadShareContent(l: LeadProfile): ShareContent {
  return {
    module: "leads",
    recordType: "lead",
    recordId: l.id,
    recordLabel: l.name,
    title: `Lead — ${l.name}`,
    subtitle: l.assigned_advisor?.full_name ? `Responsável: ${l.assigned_advisor.full_name}` : null,
    highlights: [
      { label: "Situação", value: l.status },
      { label: "Interesse", value: l.interest ?? "—" },
      { label: "Patrimônio estimado", value: money(l.estimated_net_worth) },
    ],
    sections: [
      {
        title: "Dados do lead",
        lines: [
          { label: "Origem", value: l.source ?? "—" },
          { label: "Produto de interesse", value: l.product_interest ?? "—" },
          { label: "Objetivo", value: l.objective ?? "—" },
          { label: "Cadastrado em", value: formatDate(l.created_at) },
        ],
      },
    ],
    generatedAt: now(),
    path: `/leads/${l.id}`,
  };
}

const OPP_STATUS: Record<string, string> = { open: "Em aberto", won: "Ganha", lost: "Perdida" };

export function buildOpportunityShareContent(o: OpportunityProfile): ShareContent {
  return {
    module: "oportunidades",
    recordType: "oportunidade",
    recordId: o.id,
    recordLabel: o.title,
    title: `Oportunidade — ${o.title}`,
    subtitle: o.client?.full_name ?? null,
    highlights: [
      { label: "Valor estimado", value: money(o.estimated_value) },
      { label: "Situação", value: OPP_STATUS[o.status] ?? o.status },
      { label: "Previsão de fechamento", value: o.expected_close_date ? formatDate(o.expected_close_date) : "—" },
    ],
    sections: [
      {
        title: "Dados da oportunidade",
        lines: [
          { label: "Produto", value: o.product ?? "—" },
          { label: "Tipo", value: o.opportunity_type ?? "—" },
          { label: "Prioridade", value: o.priority },
        ],
      },
    ],
    generatedAt: now(),
    path: `/oportunidades/${o.id}`,
  };
}
