import { can, PERMISSION, type PermissionList } from "@/lib/auth/permissions";
import { getConsortiumInstallments } from "@/lib/data/consortiums";
import { getCreditLettersOverview } from "@/lib/data/credit-letters";
import type { DashboardAttentionItem } from "@/lib/data/dashboard";
import { getDocumentCenterRows } from "@/lib/data/document-center";
import { getFinanceAccounts, getFinanceLedger } from "@/lib/data/finance";
import { getPaymentDashboardData } from "@/lib/data/payments";
import { createClient } from "@/lib/supabase/server";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { byNature, dueWithin, isOverdue, monthKey, remaining, totalBalance } from "@/lib/utils/finance";
import { contractStatusLabel } from "@/lib/utils/consortium-helpers";
import { computeCenterKpis } from "@/lib/utils/document-center-helpers";
import { daysFromToday, isEffectivelyOverdue } from "@/lib/utils/installment-helpers";

/**
 * Centro de comando (Etapa 3a) — o Painel passa a enxergar a operação da
 * Primo Invest. Nada é recalculado aqui: cada número vem do MESMO leitor
 * que o módulo de origem usa (Cartas de Crédito, Parcelas, Pagamentos,
 * Documentos), para o Painel nunca divergir da tela do módulo.
 */

export type CommandSeverity = "critical" | "warning" | "info";

export type CommandAttentionItem = {
  source: "cartas" | "pagamentos" | "documentos" | "relacionamento" | "financeiro";
  title: string;
  detail: string;
  href: string;
  severity: CommandSeverity;
};

export type CommandCenterData = {
  letters: { total: number; contractedCredit: number; contemplated: number; transfersPending: number; documentationIncomplete: number };
  installments: { overdue: number; overdueAmount: number; dueIn7: number; dueIn7Amount: number };
  payments: { awaitingReview: number; exceptions: number } | null;
  documents: { pending: number; expiring: number; expired: number; awaitingApproval: number };
  /** Etapa 4d: o dinheiro da própria Primo Invest — só para quem tem "Ver o financeiro". */
  finance: CommandFinance | null;
  attention: CommandAttentionItem[];
  charts: {
    lettersByStatus: { name: string; total: number }[];
    dueNext30: { name: string; total: number }[];
  };
};

export type CommandFinance = {
  balance: number;
  accounts: number;
  payIn7: number;
  payIn7Count: number;
  payOverdue: number;
  payOverdueCount: number;
  receiveOverdue: number;
  receiveOverdueCount: number;
  commissionsPending: number;
  commissionsPendingCount: number;
  /** Despesas fixas e variáveis PAGAS no mês atual. */
  fixedMonth: number;
  variableMonth: number;
};

/** Mesmos cálculos do painel do Financeiro (lib/utils/finance.ts). */
async function getCommandFinance(organizationId: string): Promise<CommandFinance> {
  const today = todayInBrasilia();
  const supabase = await createClient();
  const [accounts, { entries, movements }, commissionsRes] = await Promise.all([
    getFinanceAccounts(organizationId),
    getFinanceLedger(organizationId),
    supabase.from("commissions").select("amount").eq("organization_id", organizationId).eq("status", "pending"),
  ]);
  if (commissionsRes.error) throw commissionsRes.error;
  const sum = (list: { amount: number }[]) => Math.round(list.reduce((s, e) => s + Number(e.amount), 0) * 100) / 100;
  // Em aberto conta pelo que ainda falta (pagamentos parciais já descontados).
  const sumLeft = (list: typeof entries) => Math.round(list.reduce((s, e) => s + remaining(e), 0) * 100) / 100;
  const overdue = entries.filter((e) => isOverdue(e, today));
  const payOverdue = overdue.filter((e) => e.kind === "expense");
  const receiveOverdue = overdue.filter((e) => e.kind === "income");
  const payIn7 = dueWithin(entries, today, 7, "expense");
  const pendingCommissions = (commissionsRes.data ?? []) as { amount: number }[];
  const natures = byNature(movements.filter((m) => monthKey(m.movedOn) === monthKey(today)));
  return {
    balance: totalBalance(accounts, movements, today),
    accounts: accounts.filter((a) => a.isActive).length,
    payIn7: sumLeft(payIn7),
    payIn7Count: payIn7.length,
    payOverdue: sumLeft(payOverdue),
    payOverdueCount: payOverdue.length,
    receiveOverdue: sumLeft(receiveOverdue),
    receiveOverdueCount: receiveOverdue.length,
    commissionsPending: sum(pendingCommissions),
    commissionsPendingCount: pendingCommissions.length,
    fixedMonth: natures.find((n) => n.nature === "fixed")?.total ?? 0,
    variableMonth: natures.find((n) => n.nature === "variable")?.total ?? 0,
  };
}

const PRIORITY_TO_SEVERITY: Record<DashboardAttentionItem["priority"], CommandSeverity> = {
  Alta: "critical",
  Média: "warning",
  Baixa: "info",
};

const SEVERITY_ORDER: Record<CommandSeverity, number> = { critical: 0, warning: 1, info: 2 };

const UNPAID = new Set(["paid", "exempt", "cancelled", "amortized"]);

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export async function getCommandCenterData(
  organizationId: string,
  permissions: PermissionList,
  relationshipAttention: DashboardAttentionItem[],
): Promise<CommandCenterData> {
  const canPayments = can(permissions, PERMISSION.paymentsWrite);
  const canFinance = can(permissions, PERMISSION.financeRead);
  const [overview, installments, docRows, payments, finance] = await Promise.all([
    getCreditLettersOverview(organizationId, contractStatusLabel),
    getConsortiumInstallments(organizationId),
    getDocumentCenterRows(organizationId),
    canPayments ? getPaymentDashboardData(organizationId) : Promise.resolve(null),
    canFinance ? getCommandFinance(organizationId) : Promise.resolve(null),
  ]);

  // Parcelas: atraso e próximos 7 / 30 dias (mesma regra da tela Parcelas).
  const open = installments.filter((i) => !UNPAID.has(i.status) && i.dueDate);
  const overdue = installments.filter(isEffectivelyOverdue);
  const dueIn7 = open.filter((i) => {
    const d = daysFromToday(i.dueDate!);
    return d >= 0 && d <= 7;
  });
  const weeks = [
    { name: "Esta semana", from: 0, to: 6 },
    { name: "Próxima semana", from: 7, to: 13 },
    { name: "Em 3 semanas", from: 14, to: 20 },
    { name: "Em 4 semanas", from: 21, to: 30 },
  ].map((w) => ({
    name: w.name,
    total: open
      .filter((i) => {
        const d = daysFromToday(i.dueDate!);
        return d >= w.from && d <= w.to;
      })
      .reduce((s, i) => s + Number(i.amount ?? 0), 0),
  }));

  const docs = computeCenterKpis(docRows);

  const attention: CommandAttentionItem[] = [
    // Cartas: os alertas já calculados pela Visão geral do módulo.
    ...overview.attention.map((a) => ({ source: "cartas" as const, title: a.title, detail: a.detail, href: a.href, severity: a.severity })),
  ];
  if (payments && payments.exceptions > 0) {
    attention.push({
      source: "pagamentos",
      title: plural(payments.exceptions, "exceção de pagamento", "exceções de pagamento"),
      detail: "Comprovantes que o sistema não conseguiu conciliar sozinho",
      href: "/pagamentos",
      severity: "warning",
    });
  }
  if (payments && payments.awaitingReview > 0) {
    attention.push({
      source: "pagamentos",
      title: plural(payments.awaitingReview, "comprovante aguardando revisão", "comprovantes aguardando revisão"),
      detail: "Confirme ou corrija a parcela sugerida",
      href: "/pagamentos",
      severity: "info",
    });
  }
  if (docs.vencidos > 0) {
    attention.push({
      source: "documentos",
      title: plural(docs.vencidos, "documento vencido", "documentos vencidos"),
      detail: "Solicitações ou documentos com prazo já passado",
      href: "/documentos/documentos",
      severity: "critical",
    });
  }
  if (docs.vencendo > 0) {
    attention.push({
      source: "documentos",
      title: plural(docs.vencendo, "documento vencendo", "documentos vencendo"),
      detail: "Prazo próximo do fim",
      href: "/documentos/documentos",
      severity: "warning",
    });
  }
  if (docs.aguardandoAprovacao > 0) {
    attention.push({
      source: "documentos",
      title: plural(docs.aguardandoAprovacao, "documento aguardando aprovação", "documentos aguardando aprovação"),
      detail: "Enviados e esperando a conferência da equipe",
      href: "/documentos/documentos",
      severity: "info",
    });
  }
  if (finance) {
    const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    if (finance.payOverdueCount > 0) {
      attention.push({
        source: "financeiro",
        title: plural(finance.payOverdueCount, "conta a pagar atrasada", "contas a pagar atrasadas"),
        detail: `${brl(finance.payOverdue)} da Primo Invest com vencimento passado`,
        href: "/financeiro/contas-a-pagar?situacao=overdue",
        severity: "critical",
      });
    }
    if (finance.receiveOverdueCount > 0) {
      attention.push({
        source: "financeiro",
        title: plural(finance.receiveOverdueCount, "recebimento atrasado", "recebimentos atrasados"),
        detail: `${brl(finance.receiveOverdue)} a receber com vencimento passado`,
        href: "/financeiro/contas-a-receber?situacao=overdue",
        severity: "warning",
      });
    }
    if (finance.payIn7Count > 0) {
      attention.push({
        source: "financeiro",
        title: plural(finance.payIn7Count, "conta vence em 7 dias", "contas vencem em 7 dias"),
        detail: `${brl(finance.payIn7)} a pagar na próxima semana`,
        href: "/financeiro/contas-a-pagar?situacao=7d",
        severity: "warning",
      });
    }
    if (finance.commissionsPendingCount > 0) {
      attention.push({
        source: "financeiro",
        title: plural(finance.commissionsPendingCount, "comissão a aprovar", "comissões a aprovar"),
        detail: `${brl(finance.commissionsPending)} calculados e esperando aprovação`,
        href: "/financeiro/comissoes",
        severity: "info",
      });
    }
  }
  for (const r of relationshipAttention) {
    const detail = r.href.startsWith("/tarefas") ? "Tarefas" : r.href.startsWith("/leads") ? "Leads" : r.href.startsWith("/oportunidades") ? "Oportunidades" : "Abrir no módulo";
    attention.push({ source: "relacionamento", title: r.description, detail, href: r.href, severity: PRIORITY_TO_SEVERITY[r.priority] });
  }
  attention.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  return {
    letters: {
      total: overview.totals.letters,
      contractedCredit: overview.totals.contractedCredit,
      contemplated: overview.totals.contemplated,
      transfersPending: overview.totals.transfersPending,
      documentationIncomplete: overview.totals.documentationIncomplete,
    },
    installments: {
      overdue: overdue.length,
      overdueAmount: overdue.reduce((s, i) => s + Number(i.amount ?? 0), 0),
      dueIn7: dueIn7.length,
      dueIn7Amount: dueIn7.reduce((s, i) => s + Number(i.amount ?? 0), 0),
    },
    payments: payments ? { awaitingReview: payments.awaitingReview, exceptions: payments.exceptions } : null,
    documents: {
      pending: docs.pendentes,
      expiring: docs.vencendo,
      expired: docs.vencidos,
      awaitingApproval: docs.aguardandoAprovacao,
    },
    finance,
    attention,
    charts: { lettersByStatus: overview.charts.byStatus, dueNext30: weeks },
  };
}
