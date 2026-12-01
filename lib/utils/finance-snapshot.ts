/**
 * Retrato financeiro da Primo Invest (Etapa A2) — UM formato, com versão,
 * para pessoas, relatórios e para a futura IA contadora. Função pura: recebe
 * os dados já lidos do banco e devolve o retrato. Cada número leva a ORIGEM:
 * a regra de cálculo, o regime (caixa ou competência) e a tela onde conferir.
 *
 * Regras (as mesmas das telas, testadas em lib/supabase/__tests__):
 * - realizado = movimentações ATIVAS (pagamentos/recebimentos);
 *   transferência entre contas mexe no saldo, nunca no resultado;
 * - previsto = o que FALTA dos lançamentos em aberto;
 * - competência = mês a que o lançamento pertence;
 * - só o dinheiro DA Primo Invest — nada de clientes.
 */

import {
  accountBalance,
  addDays,
  byCategory,
  byCostCenter,
  byNature,
  closingChecklist,
  matchesSituation,
  monthKey,
  monthLabel,
  monthsBetween,
  natureSeries,
  pendingCount,
  periodTotals,
  projection,
  remaining,
  resultStatement,
  round,
  totalBalance,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceCostCenter,
  type FinanceEntry,
  type FinanceMovement,
} from "./finance.ts";

export const SNAPSHOT_VERSION = "1.0";

/** Um número com a explicação de onde veio. */
export type Metric = {
  valor: number;
  /** O que é, em português simples. */
  descricao: string;
  /** Como foi calculado. */
  regra: string;
  regime: "caixa" | "competencia" | "previsao" | "saldo";
  /** Tela do sistema onde conferir (caminho relativo). */
  tela: string;
};

export type FinancialSnapshot = {
  versao: string;
  empresa: "Primo Invest";
  geradoEm: string;
  hoje: string;
  periodo: { de: string; ate: string; meses: string[] };
  avisos: string[];
  saldos: {
    total: Metric;
    contas: { nome: string; tipo: string; ativa: boolean; exemplo: boolean; saldo: number; saldoInicial: number; dataSaldoInicial: string }[];
  };
  resultado: {
    caixa: { receitas: Metric; despesas: Metric; resultado: Metric };
    competencia: { receitas: Metric; despesas: Metric; resultado: Metric };
  };
  custos: { fixos: Metric; variaveis: Metric; extraordinarios: Metric; compraDeBens: Metric; semTipo: Metric };
  porCategoria: { receitas: { nome: string; total: number }[]; despesas: { nome: string; total: number }[]; regra: string };
  porArea: { areas: { nome: string; total: number; participacao: number }[]; regra: string };
  mensal: { mes: string; rotulo: string; receitas: number; despesas: number; resultado: number; fixos: number; variaveis: number }[];
  vencimentos: {
    pagar: { vencidas: Metric; hoje: Metric; proximos7: Metric; proximos30: Metric; totalEmAberto: Metric };
    receber: { atrasados: Metric; proximos30: Metric; totalEmAberto: Metric };
  };
  projecao: { semanas: { semana: string; saldo: number }[]; menorSaldo: Metric; regra: string };
  fechamentos: { mes: string; situacao: "fechado" | "reaberto" | "aberto"; pendencias: number }[];
  pendenciasDoMesAtual: { mes: string; total: number; itens: { tipo: string; descricao: string; quantidade: number; valor: number | null; tela: string; contaComoPendencia: boolean }[] };
  contagens: { lancamentos: number; emAberto: number; quitados: number; cancelados: number; movimentacoes: number; exemplos: number };
};

const TELA = {
  contas: "/financeiro/contas",
  receitas: "/financeiro/receitas?situacao=settled",
  despesas: "/financeiro/despesas?situacao=settled",
  resultado: "/financeiro/resultado",
  pagar: "/financeiro/contas-a-pagar",
  receber: "/financeiro/contas-a-receber",
  fluxo: "/financeiro/fluxo-de-caixa",
  fechamento: "/financeiro/fechamento",
};

function metric(valor: number, descricao: string, regra: string, regime: Metric["regime"], tela: string): Metric {
  return { valor: round(valor), descricao, regra, regime, tela };
}

export function buildFinancialSnapshot(input: {
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  costCenters: FinanceCostCenter[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  closures: { month: string; status: "closed" | "reopened"; pendingCount: number }[];
  from: string;
  to: string;
  today: string;
  generatedAt?: string;
}): FinancialSnapshot {
  const { accounts, categories, costCenters, entries, movements, closures, from, to, today } = input;
  const months = monthsBetween(from, to);
  const inPeriod = movements.filter((m) => m.movedOn >= from && m.movedOn <= to);
  const cash = periodTotals(movements, from, to);
  const accrual = resultStatement(entries, movements, months, "accrual", categories.map((c) => c.name));
  const nat = byNature(inPeriod);
  const natOf = (n: string | null) => nat.find((x) => x.nature === n)?.total ?? 0;
  const pick = (kind: "income" | "expense", s: Parameters<typeof matchesSituation>[1]) =>
    entries.filter((e) => e.kind === kind && matchesSituation(e, s, today));
  const left = (list: FinanceEntry[]) => list.reduce((s, e) => s + remaining(e), 0);
  const series = natureSeries(movements, months);
  const cashByMonth = months.map((m) => {
    const first = `${m}-01`;
    const last = addDays(`${monthKey(addDays(first, 32))}-01`, -1);
    return periodTotals(movements, first, last);
  });
  const proj = projection(accounts, entries, movements, today, 13);
  const minWeek = proj.slice(1).reduce<{ label: string; balance: number } | null>((m, p) => (!m || p.balance < m.balance ? p : m), null);
  const currentMonth = monthKey(today);
  const checklist = closingChecklist({ accounts, entries, movements, month: currentMonth, today });
  const avisos: string[] = [];
  if (entries.some((e) => e.isSample)) avisos.push("Há dados de EXEMPLO carregados; eles entram nos números até serem removidos.");
  if (!accounts.length) avisos.push("Nenhuma conta cadastrada: os saldos ficam zerados.");
  if (proj.length > 1 && minWeek && minWeek.balance < 0) avisos.push(`Previsão: o saldo fica negativo na semana de ${minWeek.label}.`);

  return {
    versao: SNAPSHOT_VERSION,
    empresa: "Primo Invest",
    geradoEm: input.generatedAt ?? new Date().toISOString(),
    hoje: today,
    periodo: { de: from, ate: to, meses: months },
    avisos,
    saldos: {
      total: metric(totalBalance(accounts, movements, today), "Dinheiro hoje nas contas ativas", "saldo inicial + movimentações ativas desde a data do saldo inicial", "saldo", TELA.contas),
      contas: accounts.map((a) => ({
        nome: a.name,
        tipo: a.kind === "bank" ? "banco" : a.kind === "cash" ? "caixa" : "aplicação",
        ativa: a.isActive,
        exemplo: Boolean(a.isSample),
        saldo: accountBalance(a, movements, today),
        saldoInicial: a.openingBalance,
        dataSaldoInicial: a.openingDate,
      })),
    },
    resultado: {
      caixa: {
        receitas: metric(cash.income, "Dinheiro que entrou no período", "soma dos recebimentos ativos com data no período", "caixa", TELA.receitas),
        despesas: metric(cash.expense, "Dinheiro que saiu no período", "soma dos pagamentos ativos com data no período", "caixa", TELA.despesas),
        resultado: metric(cash.result, "Sobrou ou faltou no período (caixa)", "receitas − despesas pelo regime de caixa; transferências não contam", "caixa", TELA.resultado),
      },
      competencia: {
        receitas: metric(accrual.sumIncome, "Receitas que pertencem ao período", "lançamentos não cancelados com competência no período (quitados pelo valor pago, em aberto pelo previsto)", "competencia", TELA.resultado),
        despesas: metric(accrual.sumExpense, "Despesas que pertencem ao período", "lançamentos não cancelados com competência no período", "competencia", TELA.resultado),
        resultado: metric(accrual.sumResult, "Resultado do período (competência)", "receitas − despesas pelo regime de competência", "competencia", TELA.resultado),
      },
    },
    custos: {
      fixos: metric(natOf("fixed"), "Despesas fixas pagas no período", "pagamentos de despesas do tipo Fixa", "caixa", "/financeiro/despesas?natureza=fixed&situacao=settled"),
      variaveis: metric(natOf("variable"), "Despesas variáveis pagas no período", "pagamentos de despesas do tipo Variável", "caixa", "/financeiro/despesas?natureza=variable&situacao=settled"),
      extraordinarios: metric(natOf("extraordinary"), "Despesas extraordinárias pagas", "pagamentos de despesas do tipo Extraordinária", "caixa", "/financeiro/despesas?natureza=extraordinary&situacao=settled"),
      compraDeBens: metric(natOf("asset"), "Compras de bens pagas", "pagamentos de despesas do tipo Compra de bens (investimento, não despesa do dia a dia)", "caixa", "/financeiro/despesas?natureza=asset&situacao=settled"),
      semTipo: metric(natOf(null), "Despesas pagas ainda sem tipo", "pagamentos de despesas sem tipo — falta classificar", "caixa", "/financeiro/despesas?natureza=sem&situacao=settled"),
    },
    porCategoria: {
      receitas: byCategory(inPeriod, "income").map((c) => ({ nome: c.name, total: c.total })),
      despesas: byCategory(inPeriod, "expense").map((c) => ({ nome: c.name, total: c.total })),
      regra: "regime de caixa: pagamentos e recebimentos ativos no período, pela categoria do lançamento",
    },
    porArea: {
      areas: byCostCenter(entries, inPeriod, costCenters).map((a) => ({ nome: a.name, total: a.total, participacao: a.share })),
      regra: "despesas pagas no período, divididas entre as áreas pelos percentuais de cada lançamento; sem divisão = Sem área",
    },
    mensal: months.map((m, i) => ({
      mes: m,
      rotulo: monthLabel(m),
      receitas: cashByMonth[i].income,
      despesas: cashByMonth[i].expense,
      resultado: cashByMonth[i].result,
      fixos: series[i].fixed,
      variaveis: series[i].variable,
    })),
    vencimentos: {
      pagar: {
        vencidas: metric(left(pick("expense", "overdue")), "Contas a pagar vencidas", "o que falta das despesas em aberto com vencimento antes de hoje", "previsao", `${TELA.pagar}?situacao=overdue`),
        hoje: metric(left(pick("expense", "today")), "Contas que vencem hoje", "o que falta das despesas em aberto que vencem hoje", "previsao", `${TELA.pagar}?situacao=today`),
        proximos7: metric(left(pick("expense", "7d")), "A pagar nos próximos 7 dias", "o que falta das despesas em aberto que vencem de hoje a 7 dias", "previsao", `${TELA.pagar}?situacao=7d`),
        proximos30: metric(left(pick("expense", "30d")), "A pagar nos próximos 30 dias", "o que falta das despesas em aberto que vencem de hoje a 30 dias", "previsao", `${TELA.pagar}?situacao=30d`),
        totalEmAberto: metric(left(pick("expense", "open")), "Total a pagar em aberto", "o que falta de todas as despesas em aberto", "previsao", TELA.pagar),
      },
      receber: {
        atrasados: metric(left(pick("income", "overdue")), "Recebimentos atrasados", "o que falta das receitas em aberto com vencimento antes de hoje", "previsao", `${TELA.receber}?situacao=overdue`),
        proximos30: metric(left(pick("income", "30d")), "A receber nos próximos 30 dias", "o que falta das receitas em aberto que vencem de hoje a 30 dias", "previsao", `${TELA.receber}?situacao=30d`),
        totalEmAberto: metric(left(pick("income", "open")), "Total a receber em aberto", "o que falta de todas as receitas em aberto", "previsao", TELA.receber),
      },
    },
    projecao: {
      semanas: proj.map((p) => ({ semana: p.label, saldo: p.balance })),
      menorSaldo: metric(minWeek ? minWeek.balance : totalBalance(accounts, movements, today), `Menor saldo previsto nas próximas 13 semanas${minWeek ? ` (semana de ${minWeek.label})` : ""}`, "saldo de hoje + o que falta pagar e receber, semana a semana; vencidos entram na 1ª semana", "previsao", TELA.fluxo),
      regra: "é PREVISÃO: depende de as contas em aberto serem pagas e recebidas nas datas",
    },
    fechamentos: months.map((m) => {
      const c = closures.find((x) => x.month === m);
      return { mes: m, situacao: c ? (c.status === "closed" ? "fechado" : "reaberto") : "aberto", pendencias: c?.pendingCount ?? 0 };
    }),
    pendenciasDoMesAtual: {
      mes: currentMonth,
      total: pendingCount(checklist),
      itens: checklist.map((i) => ({ tipo: i.key, descricao: i.label, quantidade: i.count, valor: i.amount, tela: i.href, contaComoPendencia: i.severity === "atencao" })),
    },
    contagens: {
      lancamentos: entries.length,
      emAberto: entries.filter((e) => e.status === "planned").length,
      quitados: entries.filter((e) => e.status === "settled").length,
      cancelados: entries.filter((e) => e.status === "cancelled").length,
      movimentacoes: movements.filter((m) => m.status === "active").length,
      exemplos: entries.filter((e) => e.isSample).length,
    },
  };
}
