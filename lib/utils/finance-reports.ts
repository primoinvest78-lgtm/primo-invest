/**
 * Os 12 relatórios gerenciais do item 11 do pedido, como planilhas (linhas
 * para CSV/Excel). Funções puras: usam os MESMOS cálculos do painel
 * (lib/utils/finance.ts), então os números batem com as telas.
 */

import {
  addDays,
  addMonths,
  allocationAmounts,
  budgetStatus,
  byCategory,
  byCostCenter,
  cashFlow,
  entryStage,
  isRealizedPayment,
  monthKey,
  monthLabel,
  monthsBetween,
  NATURE_LABEL,
  natureSeries,
  periodTotals,
  remaining,
  resultStatement,
  round,
  stageLabel,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceCostCenter,
  type FinanceEntry,
  type FinanceMovement,
} from "./finance.ts";

export type Cell = string | number | null;

export type ReportInput = {
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  costCenters: FinanceCostCenter[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  from: string;
  to: string;
  today: string;
};

export type ReportKey =
  | "demonstrativo"
  | "fluxo"
  | "despesas-categoria"
  | "fixos-variaveis"
  | "centro-custo"
  | "receitas-origem"
  | "contas-pagar"
  | "contas-receber"
  | "orcamento"
  | "evolucao-resultado"
  | "evolucao-saldo"
  | "recorrentes";

export const REPORTS: { key: ReportKey; title: string; description: string }[] = [
  { key: "demonstrativo", title: "1. Demonstrativo gerencial de receitas e despesas", description: "Receitas e despesas por categoria, mês a mês, com resultado e margem (regime de caixa)." },
  { key: "fluxo", title: "2. Fluxo de caixa mensal", description: "Saldo inicial, entradas, saídas, abertura de contas e saldo final de cada mês." },
  { key: "despesas-categoria", title: "3. Despesas por categoria", description: "Quanto foi pago em cada categoria no período e a participação no total." },
  { key: "fixos-variaveis", title: "4. Custos fixos x variáveis", description: "Custo fixo, custo variável, extraordinárias e compra de bens, mês a mês." },
  { key: "centro-custo", title: "5. Despesas por centro de custo", description: "Quanto cada área da empresa gastou e a participação." },
  { key: "receitas-origem", title: "6. Receitas por origem", description: "Recebido por categoria e por quem pagou." },
  { key: "contas-pagar", title: "7. Contas a pagar", description: "Tudo em aberto: vencimento, valor, quanto falta e situação." },
  { key: "contas-receber", title: "8. Contas a receber", description: "Tudo em aberto a receber: vencimento, valor, quanto falta e situação." },
  { key: "orcamento", title: "9. Orçamento x realizado", description: "Orçado, realizado, diferença e % usado por categoria." },
  { key: "evolucao-resultado", title: "10. Evolução do resultado mensal", description: "Receitas, despesas, resultado e resultado acumulado, mês a mês." },
  { key: "evolucao-saldo", title: "11. Evolução do saldo financeiro", description: "Saldo no fim de cada mês, no total e por conta." },
  { key: "recorrentes", title: "12. Despesas recorrentes", description: "Despesas que se repetem: valor, quantas faltam e o próximo vencimento." },
];

const d = (iso: string | null | undefined) => (iso ? iso.split("-").reverse().join("/") : "");

function paidIn(input: ReportInput) {
  return input.movements.filter((m) => isRealizedPayment(m) && m.movedOn >= input.from && m.movedOn <= input.to);
}

export function buildReport(key: ReportKey, input: ReportInput): { title: string; rows: Cell[][] } {
  const { accounts, categories, costCenters, entries, movements, from, to, today } = input;
  const months = monthsBetween(from, to);
  const head = (title: string): Cell[][] => [[`Primo Invest — ${title}`], [`Período: ${d(from)} a ${d(to)}`], []];
  const meta = REPORTS.find((r) => r.key === key)!;
  const title = meta.title.replace(/^\d+\.\s*/, "");

  switch (key) {
    case "demonstrativo": {
      const st = resultStatement(entries, movements, months, "cash", categories.map((c) => c.name));
      const labels = months.map(monthLabel);
      return {
        title,
        rows: [
          ...head(title),
          ["Linha", ...labels, "Total"],
          ["RECEITAS"],
          ...st.income.map((r) => [r.name, ...r.values, r.total]),
          ["Total de receitas", ...st.totalIncome, st.sumIncome],
          ["DESPESAS"],
          ...st.expense.map((r) => [r.name, ...r.values, r.total]),
          ["Total de despesas", ...st.totalExpense, st.sumExpense],
          ["Resultado", ...st.result, st.sumResult],
          ["Margem (%)", ...st.margin.map((m) => (m === null ? "" : m)), st.sumMargin ?? ""],
        ],
      };
    }
    case "fluxo": {
      const flow = cashFlow(accounts, movements, months);
      return {
        title,
        rows: [...head(title), ["Mês", "Saldo inicial", "Entradas", "Saídas", "Abertura de contas", "Saldo final"], ...flow.map((f) => [f.label, f.opening, f.income, f.expense, f.newAccounts, f.closing])],
      };
    }
    case "despesas-categoria": {
      const list = byCategory(paidIn(input), "expense");
      const total = list.reduce((s, c) => s + c.total, 0);
      return {
        title,
        rows: [...head(title), ["Categoria", "Pago no período", "Participação (%)"], ...list.map((c) => [c.name, c.total, total ? round((c.total / total) * 100) : 0]), ["Total", round(total), 100]],
      };
    }
    case "fixos-variaveis": {
      const series = natureSeries(movements, months);
      const sum = (k: "fixed" | "variable" | "extraordinary" | "asset" | "none") => round(series.reduce((s, p) => s + p[k], 0));
      return {
        title,
        rows: [
          ...head(title),
          ["Mês", "Custo fixo", "Custo variável", NATURE_LABEL.extraordinary, NATURE_LABEL.asset, "Sem tipo"],
          ...series.map((p) => [p.label, p.fixed, p.variable, p.extraordinary, p.asset, p.none]),
          ["Total", sum("fixed"), sum("variable"), sum("extraordinary"), sum("asset"), sum("none")],
        ],
      };
    }
    case "centro-custo": {
      const list = byCostCenter(entries, paidIn(input), costCenters);
      return { title, rows: [...head(title), ["Área (centro de custo)", "Pago no período", "Participação (%)"], ...list.map((a) => [a.name, a.total, a.share])] };
    }
    case "receitas-origem": {
      const map = new Map<string, number>();
      const byId = new Map(entries.map((e) => [e.id, e]));
      for (const m of paidIn(input)) {
        if (m.entryKind !== "income") continue;
        const e = m.entryId ? byId.get(m.entryId) : undefined;
        const k = `${m.categoryName ?? "Sem categoria"}|${e?.counterparty ?? "Não informado"}`;
        map.set(k, (map.get(k) ?? 0) + m.amount);
      }
      const list = [...map.entries()].map(([k, v]) => ({ cat: k.split("|")[0], who: k.split("|")[1], total: round(v) })).sort((a, b) => b.total - a.total);
      const total = list.reduce((s, x) => s + x.total, 0);
      return { title, rows: [...head(title), ["Categoria (origem)", "Quem pagou", "Recebido no período"], ...list.map((x) => [x.cat, x.who, x.total]), ["Total", "", round(total)]] };
    }
    case "contas-pagar":
    case "contas-receber": {
      const kind = key === "contas-pagar" ? "expense" : "income";
      const open = entries.filter((e) => e.kind === kind && e.status === "planned").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const centerName = new Map(costCenters.map((c) => [c.id, c.name]));
      return {
        title,
        rows: [
          ...head(title),
          ["Vencimento", "Situação", "Descrição", kind === "expense" ? "Fornecedor" : "Quem paga", "Categoria", "Área", "Valor original", "Já pago", "Falta", "Conta"],
          ...open.map((e) => [
            d(e.dueDate),
            stageLabel(entryStage(e, today), e.kind),
            e.description,
            e.counterparty ?? "",
            e.categoryName,
            allocationAmounts(e.amount, e.allocations).map((a) => centerName.get(a.costCenterId) ?? "").join(" / "),
            e.amount,
            e.paidAmount,
            remaining(e),
            e.accountName ?? "",
          ]),
          ["Total", "", "", "", "", "", round(open.reduce((s, e) => s + e.amount, 0)), round(open.reduce((s, e) => s + e.paidAmount, 0)), round(open.reduce((s, e) => s + remaining(e), 0)), ""],
        ],
      };
    }
    case "orcamento": {
      const list = budgetStatus({ categories, movements, from, to, today });
      return {
        title,
        rows: [
          ...head(title),
          ["Categoria", "Orçado", "Realizado", "Diferença (restante)", "Usado (%)", "Situação"],
          ...list.map((b) => [b.name, b.budget, b.spent, b.difference, b.usedPct, b.status === "estourou" ? "Estourou" : b.status === "atencao" ? "Atenção (80%+)" : "Dentro"]),
        ],
      };
    }
    case "evolucao-resultado": {
      let acc = 0;
      return {
        title,
        rows: [
          ...head(title),
          ["Mês", "Receitas", "Despesas", "Resultado", "Resultado acumulado"],
          ...months.map((m) => {
            const first = `${m}-01`;
            const t = periodTotals(movements, first, addDays(addMonths(first, 1), -1));
            acc = round(acc + t.result);
            return [monthLabel(m), t.income, t.expense, t.result, acc];
          }),
        ],
      };
    }
    case "evolucao-saldo": {
      const flow = cashFlow(accounts, movements, months);
      return {
        title,
        rows: [
          ...head(title),
          ["Mês", "Saldo total no fim do mês", ...accounts.map((a) => a.name)],
          ...flow.map((f) => {
            const last = addDays(addMonths(`${f.key}-01`, 1), -1);
            return [f.label, f.closing, ...accounts.map((a) => (a.openingDate <= last ? cashFlow([a], movements, [f.key])[0].closing : ""))];
          }),
        ],
      };
    }
    case "recorrentes": {
      const groups = new Map<string, FinanceEntry[]>();
      for (const e of entries) if (e.kind === "expense" && e.recurrenceGroupId) groups.set(e.recurrenceGroupId, [...(groups.get(e.recurrenceGroupId) ?? []), e]);
      const rows = [...groups.values()].map((list) => {
        const sorted = [...list].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        const open = sorted.filter((e) => e.status === "planned");
        const first = sorted[0];
        return [
          first.description.replace(/\s*\(\d+\/\d+\)\s*$/, ""),
          first.categoryName,
          first.nature ? NATURE_LABEL[first.nature] : "",
          first.amount,
          sorted.length,
          open.length,
          d(open[0]?.dueDate),
          d(sorted[sorted.length - 1].dueDate),
        ] as Cell[];
      });
      return { title, rows: [...head(title), ["Despesa", "Categoria", "Tipo", "Valor", "Total de vezes", "Em aberto", "Próximo vencimento", "Último vencimento"], ...rows] };
    }
  }
}

/** Mês do período padrão dos relatórios: o ano atual até hoje. */
export function defaultReportPeriod(today: string): { from: string; to: string } {
  return { from: `${today.slice(0, 4)}-01-01`, to: today };
}

export { monthKey };
