import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  accountBalance,
  addMonths,
  allocationAmounts,
  balanceAt,
  byCategory,
  byNature,
  cashFlow,
  cashFlowRows,
  matchesSituation,
  areaBudgetStatus,
  costCenterSeries,
  budgetStatus,
  managementSummary,
  repeatDate,
  byCostCenter,
  closingChecklist,
  monthSnapshot,
  pendingCount,
  touchesMonth,
  natureSeries,
  dueWithin,
  entryStage,
  isOverdue,
  lastMonths,
  monthlySeries,
  monthsBetween,
  periodTotals,
  projection,
  remaining,
  resultStatement,
  sharesFromAmounts,
  stageLabel,
  totalBalance,
  variation,
  yearMonths,
  type FinanceAccount,
  type FinanceEntry,
  type FinanceMovement,
} from "../../utils/finance.ts";
import { csvDate, toCsv } from "../../utils/csv.ts";
import { buildFinancialSnapshot, SNAPSHOT_VERSION } from "../../utils/finance-snapshot.ts";
import { buildReport, REPORTS } from "../../utils/finance-reports.ts";

const acc: FinanceAccount = { id: "a1", name: "Banco", kind: "bank", bankName: null, openingBalance: 1000, openingDate: "2026-11-01", isActive: true };
const cash: FinanceAccount = { id: "a2", name: "Caixa", kind: "cash", bankName: null, openingBalance: 0, openingDate: "2026-11-01", isActive: true };

let seq = 0;
function entry(p: Partial<FinanceEntry>): FinanceEntry {
  seq += 1;
  const dueDate = p.dueDate ?? "2026-11-10";
  return {
    id: `e${seq}`, kind: "expense", description: "x", categoryId: "c", categoryName: "Aluguel",
    accountId: "a1", accountName: "Banco", amount: 100, dueDate, competenceDate: p.competenceDate ?? dueDate, nature: null,
    paymentMethod: null, status: "planned", settledOn: null, settledAmount: null, paidAmount: 0, counterparty: null,
    clientId: null, contractId: null, documentId: null, recurrenceGroupId: null, recurrenceIndex: null, allocations: [],
    notes: null, cancelReason: null, createdAt: "2026-11-01T00:00:00Z", ...p,
  };
}

/** Movimentação de pagamento ligada a um lançamento (como o banco grava). */
function pay(e: FinanceEntry, amount: number, movedOn: string, p: Partial<FinanceMovement> = {}): FinanceMovement {
  seq += 1;
  return {
    id: `m${seq}`, kind: "payment", entryId: e.id, transferGroupId: null, accountId: "a1", accountName: "Banco",
    direction: e.kind === "income" ? "in" : "out", amount, movedOn, settlesEntry: false, method: null, status: "active",
    reverseReason: null, documentId: null, notes: null, createdAt: `${movedOn}T12:00:00Z`, entryKind: e.kind,
    description: e.description, categoryId: e.categoryId, categoryName: e.categoryName, nature: e.nature, ...p,
  };
}

function transfer(from: string, to: string, amount: number, movedOn: string, status: "active" | "reversed" = "active"): FinanceMovement[] {
  const base = { kind: "transfer" as const, entryId: null, transferGroupId: `g${movedOn}`, amount, movedOn, settlesEntry: false, method: null, status,
    reverseReason: status === "reversed" ? "digitado errado" : null, documentId: null, notes: null, createdAt: `${movedOn}T12:00:00Z`,
    entryKind: null, description: "Transferência", categoryId: null, categoryName: null, nature: null };
  return [
    { ...base, id: `t-out-${movedOn}`, accountId: from, accountName: from, direction: "out" },
    { ...base, id: `t-in-${movedOn}`, accountId: to, accountName: to, direction: "in" },
  ];
}

// Cenário: o que o banco teria depois de registrar os pagamentos.
const servico = entry({ kind: "income", categoryName: "Serviços", amount: 500, status: "settled", settledOn: "2026-11-05", settledAmount: 500, paidAmount: 500 });
const aluguelPago = entry({ kind: "expense", categoryName: "Aluguel", amount: 300, status: "settled", settledOn: "2026-11-08", settledAmount: 300, paidAmount: 300, nature: "fixed" });
const tecnologia = entry({ kind: "expense", categoryName: "Tecnologia", amount: 50, status: "settled", settledOn: "2026-10-20", settledAmount: 50, paidAmount: 50, nature: "fixed" });
const aluguelAberto = entry({ kind: "expense", categoryName: "Aluguel", amount: 300, dueDate: "2026-11-20" });
const receber = entry({ kind: "income", categoryName: "Serviços", amount: 800, dueDate: "2026-11-25" });
const cancelado = entry({ kind: "expense", categoryName: "Pessoal", amount: 999, status: "cancelled", cancelReason: "lançado em duplicidade" });
const atrasado = entry({ kind: "expense", categoryName: "Aluguel", amount: 300, dueDate: "2026-11-15" });

const entries: FinanceEntry[] = [servico, aluguelPago, tecnologia, aluguelAberto, receber, cancelado, atrasado];
const movements: FinanceMovement[] = [
  pay(servico, 500, "2026-11-05", { settlesEntry: true }),
  pay(aluguelPago, 300, "2026-11-08", { settlesEntry: true }),
  pay(tecnologia, 50, "2026-10-20", { settlesEntry: true }),
  // pagamento estornado do cancelado: não conta em nada
  pay(cancelado, 999, "2026-11-09", { status: "reversed", reverseReason: "lançado em duplicidade" }),
];

describe("Gestão Financeira — datas", () => {
  it("soma meses respeitando o fim do mês", () => {
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
    assert.equal(addMonths("2026-03-10", -3), "2025-12-10");
  });
  it("últimos meses em ordem", () => {
    assert.deepEqual(lastMonths("2026-11-28", 3), ["2026-09", "2026-10", "2026-11"]);
  });
});

describe("Gestão Financeira — saldos e séries", () => {
  it("saldo da conta = inicial + movimentações ativas desde a data inicial (estornado e previsto não contam)", () => {
    // 1000 + 500 − 300; o pagamento de outubro é anterior ao saldo inicial; o estornado não conta
    assert.equal(accountBalance(acc, movements), 1200);
    assert.equal(totalBalance([acc], movements), 1200);
  });
  it("série mensal separa realizado (pelas movimentações) e previsto (pelo que falta)", () => {
    const [oct, nov] = monthlySeries(entries, movements, ["2026-10", "2026-11"]);
    assert.equal(oct.expense, 50);
    assert.equal(nov.income, 500);
    assert.equal(nov.expense, 300);
    assert.equal(nov.result, 200);
    assert.equal(nov.plannedExpense, 600);
    assert.equal(nov.plannedIncome, 800);
  });
  it("categorias e tipo da despesa pelo realizado, maior primeiro", () => {
    assert.deepEqual(byCategory(movements, "expense"), [
      { name: "Aluguel", total: 300 },
      { name: "Tecnologia", total: 50 },
    ]);
    assert.deepEqual(byNature(movements), [{ nature: "fixed", total: 350 }]);
  });
  it("totais do período e variação", () => {
    assert.deepEqual(periodTotals(movements, "2026-11-01", "2026-11-30"), { income: 500, expense: 300, result: 200 });
    assert.equal(variation(150, 100), 50);
    assert.equal(variation(10, 0), null);
  });
});

describe("Gestão Financeira — pagamento parcial", () => {
  const conta = entry({ kind: "expense", categoryName: "Tecnologia", amount: 1000, dueDate: "2026-11-30", paidAmount: 400 });
  const parcial = [pay(conta, 400, "2026-11-12")];

  it("o que falta é o valor menos o já pago, e o lançamento fica parcialmente pago", () => {
    assert.equal(remaining(conta), 600);
    assert.equal(entryStage(conta, "2026-11-12"), "partial");
    assert.equal(stageLabel("partial", "expense"), "Parcialmente paga");
    assert.equal(stageLabel("partial", "income"), "Parcialmente recebida");
  });
  it("só o valor pago sai do saldo e entra no realizado; o restante continua previsto (sem duplicar)", () => {
    assert.equal(accountBalance(acc, parcial), 600);
    assert.deepEqual(periodTotals(parcial, "2026-11-01", "2026-11-30"), { income: 0, expense: 400, result: -400 });
    const [nov] = monthlySeries([conta], parcial, ["2026-11"]);
    assert.equal(nov.expense, 400);
    assert.equal(nov.plannedExpense, 600);
  });
  it("quitado e cancelado não têm nada a pagar", () => {
    assert.equal(remaining(aluguelPago), 0);
    assert.equal(remaining(cancelado), 0);
  });
});

describe("Gestão Financeira — situação calculada", () => {
  it("prevista, a vencer, vencida, paga, cancelada", () => {
    const today = "2026-11-18";
    assert.equal(entryStage(entry({ dueDate: "2026-12-20" }), today), "planned");
    assert.equal(entryStage(aluguelAberto, today), "due_soon");
    assert.equal(entryStage(atrasado, today), "overdue");
    assert.equal(stageLabel("overdue", "income"), "Atrasada");
    assert.equal(entryStage(aluguelPago, today), "paid");
    assert.equal(stageLabel("paid", "income"), "Recebida");
    assert.equal(entryStage(cancelado, today), "cancelled");
  });
});

describe("Gestão Financeira — transferências entre contas próprias", () => {
  const moves = [...movements, ...transfer("a1", "a2", 200, "2026-11-20"), ...transfer("a1", "a2", 50, "2026-11-21", "reversed")];
  it("mexem no saldo de cada conta, mas o total não muda", () => {
    assert.equal(accountBalance(acc, moves), 1000);
    assert.equal(accountBalance(cash, moves), 200);
    assert.equal(totalBalance([acc, cash], moves), 1200);
  });
  it("não são receita nem despesa", () => {
    assert.deepEqual(periodTotals(moves, "2026-11-01", "2026-11-30"), { income: 500, expense: 300, result: 200 });
    const [nov] = cashFlow([acc, cash], moves, ["2026-11"]);
    assert.equal(nov.income, 500);
    assert.equal(nov.expense, 300);
    assert.equal(nov.closing, 1200);
  });
});

describe("Gestão Financeira — divisão por centro de custo", () => {
  it("os valores das áreas somam exatamente o total", () => {
    const parts = allocationAmounts(1000, [{ costCenterId: "tec", share: 60 }, { costCenterId: "com", share: 40 }]);
    assert.deepEqual(parts, [{ costCenterId: "tec", amount: 600 }, { costCenterId: "com", amount: 400 }]);
    const thirds = allocationAmounts(100, sharesFromAmounts(100, [
      { costCenterId: "a", amount: 33.33 }, { costCenterId: "b", amount: 33.33 }, { costCenterId: "c", amount: 33.34 },
    ]));
    assert.equal(Math.round(thirds.reduce((s, p) => s + p.amount, 0) * 100) / 100, 100);
    assert.deepEqual(thirds.map((p) => p.amount), [33.33, 33.33, 33.34]);
  });
  it("percentuais somam 100", () => {
    const shares = sharesFromAmounts(999.99, [{ costCenterId: "a", amount: 333.33 }, { costCenterId: "b", amount: 666.66 }]);
    assert.equal(Math.round(shares.reduce((s, p) => s + p.share, 0) * 1e6) / 1e6, 100);
  });
});

describe("Gestão Financeira — resultado gerencial", () => {
  it("regime de caixa: só o dinheiro que mexeu, pela data do pagamento", () => {
    const r = resultStatement(entries, movements, ["2026-10", "2026-11"], "cash", ["Serviços", "Aluguel", "Tecnologia"]);
    assert.deepEqual(r.income, [{ name: "Serviços", values: [0, 500], total: 500 }]);
    assert.deepEqual(r.expense.map((x) => x.name), ["Aluguel", "Tecnologia"]);
    assert.deepEqual(r.totalExpense, [50, 300]);
    assert.deepEqual(r.result, [-50, 200]);
    assert.deepEqual(r.margin, [null, 40]);
    assert.equal(r.sumResult, 150);
    assert.equal(r.sumMargin, 30);
  });
  it("regime de competência: pelo mês a que pertence, inclui em aberto, nunca o cancelado", () => {
    const r = resultStatement(entries, movements, ["2026-11"], "accrual");
    // receitas 500 + 800; despesas 300 + 300 + 300 + 50 (Tecnologia pertence a 10/11,
    // embora paga em 20/10); o cancelado de 999 fica fora
    assert.equal(r.totalIncome[0], 1300);
    assert.equal(r.totalExpense[0], 950);
    assert.equal(r.result[0], 350);
  });
  it("competência diferente do vencimento muda o mês no regime de competência", () => {
    const novPagoDez = entry({ amount: 2500, dueDate: "2026-12-05", competenceDate: "2026-11-30" });
    const r = resultStatement([novPagoDez], [], ["2026-11", "2026-12"], "accrual");
    assert.deepEqual(r.totalExpense, [2500, 0]);
  });
});

describe("Gestão Financeira — fluxo de caixa", () => {
  it("saldo inicial + entradas − saídas + contas novas = saldo final", () => {
    const [oct, nov] = cashFlow([acc], movements, ["2026-10", "2026-11"]);
    assert.deepEqual([oct.opening, oct.income, oct.expense, oct.closing], [0, 0, 0, 0]);
    assert.equal(nov.opening, 0);
    assert.equal(nov.newAccounts, 1000);
    assert.equal(nov.income, 500);
    assert.equal(nov.expense, 300);
    assert.equal(nov.closing, 1200);
    assert.equal(balanceAt([acc], movements, "2026-10-31"), 0);
  });
  it("meses do ano e intervalos", () => {
    assert.equal(yearMonths(2026).length, 12);
    assert.deepEqual(monthsBetween("2025-11-15", "2026-02-03"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
    assert.deepEqual(monthsBetween("2026-03-01", "2026-02-01"), []);
  });
});

describe("Planilha CSV", () => {
  it("separa com ponto e vírgula, decimal com vírgula e protege texto", () => {
    assert.equal(toCsv([["Data", "Valor"], [csvDate("2026-11-05"), 1234.5], ['Aluguel; "sala"', -10]]), 'Data;Valor\r\n05/11/2026;1234,50\r\n"Aluguel; ""sala""";-10,00');
  });
});

describe("Gestão Financeira — vencimentos e projeção", () => {
  it("atrasado e a vencer", () => {
    const today = "2026-11-18";
    assert.equal(entries.filter((e) => isOverdue(e, today)).length, 1); // o de 15/11
    assert.equal(dueWithin(entries, today, 7).length, 2); // 20/11 e 25/11
    assert.equal(dueWithin(entries, today, 7, "income").length, 1);
  });
  it("projeção parte do saldo de hoje e soma o que falta (atrasado entra na 1ª semana)", () => {
    const p = projection([acc], entries, movements, "2026-11-18", 2);
    assert.equal(p[0].balance, 1200);
    // semana 1 (19–25/11): −300 (atrasado 15/11) −300 (20/11) +800 (25/11)
    assert.equal(p[1].balance, 1400);
    assert.equal(p[2].balance, 1400);
  });
  it("na projeção, o parcial entra só pelo que falta", () => {
    const conta = entry({ amount: 1000, dueDate: "2026-11-20", paidAmount: 400 });
    const p = projection([acc], [conta], [pay(conta, 400, "2026-11-12")], "2026-11-18", 1);
    assert.equal(p[0].balance, 600);
    assert.equal(p[1].balance, 0);
  });
});

describe("Gestão Financeira — filtros de situação (links ?situacao=)", () => {
  it("vencidos, hoje, 7 e 30 dias, parciais", () => {
    const today = "2026-11-18";
    const hoje = entry({ dueDate: today });
    const parcial = entry({ dueDate: "2026-12-10", paidAmount: 30 });
    assert.equal(matchesSituation(atrasado, "overdue", today), true);
    assert.equal(matchesSituation(atrasado, "7d", today), false);
    assert.equal(matchesSituation(hoje, "today", today), true);
    assert.equal(matchesSituation(hoje, "7d", today), true);
    assert.equal(matchesSituation(receber, "7d", today), true);
    assert.equal(matchesSituation(parcial, "30d", today), true);
    assert.equal(matchesSituation(parcial, "partial", today), true);
    assert.equal(matchesSituation(aluguelPago, "open", today), false);
    assert.equal(matchesSituation(aluguelPago, "settled", today), true);
    assert.equal(matchesSituation(cancelado, "all", today), true);
  });
});

describe("Gestão Financeira — fluxo de caixa dia a dia", () => {
  const base = { accounts: [acc, cash], entries, movements: [...movements, ...transfer("a1", "a2", 200, "2026-11-20")], today: "2026-11-18", accountId: null, category: null };
  it("realizado: saldo inicial da conta, pagamentos em ordem, transferência some no total", () => {
    const f = cashFlowRows({ ...base, from: "2026-11-01", to: "2026-11-30", mode: "realized" });
    assert.equal(f.opening, 0);
    assert.deepEqual(f.rows.map((r) => [r.date, r.inflow, r.outflow, r.balance]), [
      ["2026-11-01", 1000, 0, 1000],
      ["2026-11-05", 500, 0, 1500],
      ["2026-11-08", 0, 300, 1200],
    ]);
    assert.equal(f.closing, 1200);
  });
  it("uma conta só: a transferência aparece como saída", () => {
    const f = cashFlowRows({ ...base, from: "2026-11-01", to: "2026-11-30", mode: "realized", accountId: "a1" });
    assert.equal(f.rows.at(-1)?.description, "Transferência enviada");
    assert.equal(f.closing, 1000);
  });
  it("previsto: parte do saldo de hoje; o vencido entra hoje; o resto no vencimento", () => {
    const f = cashFlowRows({ ...base, from: "2026-11-18", to: "2026-11-30", mode: "planned" });
    assert.equal(f.opening, 1200);
    assert.deepEqual(f.rows.map((r) => [r.date, r.overdue]), [["2026-11-18", true], ["2026-11-20", false], ["2026-11-25", false]]);
    assert.equal(f.closing, 1400);
  });
  it("combinado: realizado até hoje + previsto depois, sem contar duas vezes", () => {
    const f = cashFlowRows({ ...base, from: "2026-11-01", to: "2026-11-30", mode: "combined" });
    assert.equal(f.closing, 1400);
    assert.equal(f.rows.filter((r) => r.nature === "planned").length, 3);
  });
});

describe("Gestão Financeira — custos fixos × variáveis", () => {
  it("separa a despesa paga por tipo e por mês (receita não entra)", () => {
    const anuncio = entry({ kind: "expense", nature: "variable", amount: 80 });
    const semTipo = entry({ kind: "expense", nature: null, amount: 20 });
    const moves = [...movements, pay(anuncio, 80, "2026-11-12"), pay(semTipo, 20, "2026-11-13")];
    const [oct, nov] = natureSeries(moves, ["2026-10", "2026-11"]);
    assert.deepEqual([oct.fixed, oct.variable], [50, 0]);
    assert.deepEqual([nov.fixed, nov.variable, nov.none], [300, 80, 20]);
  });
});

describe("Gestão Financeira — fechamento do mês", () => {
  it("lista as pendências do mês e conta só as de atenção", () => {
    const items = closingChecklist({ accounts: [acc], entries, movements, month: "2026-11", today: "2026-12-05" });
    const get = (k: string) => items.find((i) => i.key === k)!;
    // pagos/recebidos em novembro sem comprovante: serviço e aluguel
    assert.equal(get("comprovante").count, 2);
    assert.equal(get("comprovante").amount, 800);
    // despesas de novembro sem tipo: as duas de aluguel em aberto (aluguelPago tem tipo)
    assert.equal(get("sem-tipo").count, 2);
    // sem área: as três despesas de novembro + tecnologia (competência 10/11)
    assert.equal(get("sem-area").count, 4);
    // em aberto da competência, com o mês já encerrado: conta como atenção
    assert.equal(get("em-aberto").count, 3);
    assert.equal(get("em-aberto").severity, "atencao");
    // tecnologia foi paga em outubro → não aparece em novembro como "outra competência"
    assert.equal(get("competencia").count, 0);
    assert.equal(pendingCount(items), 2 + 2 + 4 + 3);
    assert.ok(get("sem-tipo").href.includes("natureza=sem") && get("sem-tipo").href.includes("mes=2026-11"));
  });
  it("o retrato bate com os cálculos das telas", () => {
    const s = monthSnapshot({ accounts: [acc], entries, movements, month: "2026-11" });
    assert.deepEqual([s.receitasCaixa, s.despesasCaixa, s.resultadoCaixa], [500, 300, 200]);
    assert.deepEqual([s.receitasCompetencia, s.despesasCompetencia], [1300, 950]);
    assert.equal(s.custosFixos, 300);
    assert.equal(s.saldoFinal, 1200);
    assert.deepEqual([s.aPagarEmAberto, s.aReceberEmAberto], [600, 800]);
  });
  it("filtro ?mes= pega competência do mês ou dinheiro mexido no mês", () => {
    assert.equal(touchesMonth(tecnologia, movements, "2026-10"), true);
    assert.equal(touchesMonth(tecnologia, movements, "2026-11"), true);
    assert.equal(touchesMonth(receber, movements, "2026-10"), false);
  });
});

describe("Gestão Financeira — gasto por área e retrato financeiro (A2)", () => {
  it("divide cada pagamento pelas áreas do lançamento; sem divisão vai para Sem área", () => {
    const soft = entry({ kind: "expense", amount: 1000, allocations: [{ costCenterId: "tec", share: 60 }, { costCenterId: "com", share: 40 }] });
    const moves = [pay(soft, 1000, "2026-11-10"), pay(aluguelPago, 300, "2026-11-08")];
    const r = byCostCenter([soft, aluguelPago], moves, [{ id: "tec", name: "Tecnologia" }, { id: "com", name: "Comercial" }]);
    assert.deepEqual(r.map((x) => [x.name, x.total]), [["Tecnologia", 600], ["Comercial", 400], ["Sem área", 300]]);
    assert.equal(Math.round(r.reduce((acc, x) => acc + x.share, 0)), 100);
  });
  it("o retrato usa os mesmos números das telas e diz a origem de cada um", () => {
    const s = buildFinancialSnapshot({
      accounts: [acc], categories: [], costCenters: [], entries, movements, closures: [{ month: "2026-10", status: "closed", pendingCount: 2 }],
      from: "2026-10-01", to: "2026-11-30", today: "2026-11-18", generatedAt: "2026-11-18T12:00:00Z",
    });
    assert.equal(s.versao, SNAPSHOT_VERSION);
    assert.equal(s.saldos.total.valor, 1200);
    assert.deepEqual([s.resultado.caixa.receitas.valor, s.resultado.caixa.despesas.valor], [500, 350]);
    assert.equal(s.resultado.caixa.resultado.regime, "caixa");
    assert.ok(s.resultado.caixa.resultado.regra.length > 10 && s.resultado.caixa.resultado.tela.startsWith("/financeiro"));
    assert.equal(s.custos.fixos.valor, 350);
    assert.equal(s.vencimentos.pagar.vencidas.valor, 300);
    assert.equal(s.vencimentos.receber.totalEmAberto.valor, 800);
    assert.deepEqual(s.fechamentos, [{ mes: "2026-10", situacao: "fechado", pendencias: 2 }, { mes: "2026-11", situacao: "aberto", pendencias: 0 }]);
    assert.equal(s.mensal.length, 2);
    assert.equal(s.contagens.cancelados, 1);
  });
});

describe("Gestão Financeira — repetição, orçamento e resumo (auditoria)", () => {
  it("repetição semanal, mensal, trimestral, semestral e anual", () => {
    assert.equal(repeatDate("2026-01-31", "week", 2), "2026-02-14");
    assert.equal(repeatDate("2026-01-31", "month", 1), "2026-02-28");
    assert.equal(repeatDate("2026-01-15", "quarter", 1), "2026-04-15");
    assert.equal(repeatDate("2026-01-15", "semester", 1), "2026-07-15");
    assert.equal(repeatDate("2024-02-29", "year", 1), "2025-02-28");
  });
  it("orçamento: orçado × realizado, atenção em 80% e estouro acima de 100%", () => {
    const cats = [
      { id: "c-al", name: "Aluguel", kind: "expense" as const, monthlyBudget: 300 },
      { id: "c-tec", name: "Tecnologia", kind: "expense" as const, monthlyBudget: 60 },
      { id: "c-mk", name: "Marketing", kind: "expense" as const, monthlyBudget: 0 },
    ];
    const al = entry({ categoryId: "c-al", amount: 250 });
    const tec = entry({ categoryId: "c-tec", amount: 70 });
    const moves = [pay(al, 250, "2026-11-05"), pay(tec, 70, "2026-11-06")];
    const r = budgetStatus({ categories: cats, movements: moves, from: "2026-11-01", to: "2026-11-15", today: "2026-11-15" });
    assert.deepEqual(r.map((b) => [b.name, b.spent, b.difference, b.status]), [["Tecnologia", 70, -10, "estourou"], ["Aluguel", 250, 50, "atencao"]]);
    // projeção linear até o fim do mês (15 de 30 dias)
    assert.equal(r.find((b) => b.name === "Aluguel")!.projected, 500);
    // em 3 meses, o orçado multiplica por 3
    const q = budgetStatus({ categories: cats, movements: moves, from: "2026-09-01", to: "2026-11-30", today: "2026-12-05" });
    assert.equal(q.find((b) => b.name === "Aluguel")!.budget, 900);
    assert.equal(q.find((b) => b.name === "Aluguel")!.projected, null);
  });
  it("resumo gerencial só fala do que existe e marca previsão", () => {
    const vazio = managementSummary({ movements: [], entries: [], accounts: [], from: "2026-11-01", to: "2026-11-30", prevFrom: "2026-10-01", prevTo: "2026-10-31", today: "2026-11-18" });
    assert.deepEqual(vazio, []);
    const r = managementSummary({ movements, entries, accounts: [acc], from: "2026-11-01", to: "2026-11-30", prevFrom: "2026-10-01", prevTo: "2026-10-31", today: "2026-11-18" });
    assert.ok(r.some((l) => l.startsWith("As despesas pagas aumentaram 500%")));
    assert.ok(r.some((l) => l.includes("superávit")));
    assert.ok(r.some((l) => l.includes("Há 1 conta a pagar vencida")));
  });
});

describe("Gestão Financeira — 12 relatórios (item 11)", () => {
  const input = { accounts: [acc], categories: [], costCenters: [], entries, movements, from: "2026-10-01", to: "2026-11-30", today: "2026-11-18" };
  it("os 12 existem e todos geram planilha com cabeçalho e período", () => {
    assert.equal(REPORTS.length, 12);
    for (const r of REPORTS) {
      const out = buildReport(r.key, input);
      assert.ok(String(out.rows[0][0]).startsWith("Primo Invest — "), r.key);
      assert.equal(out.rows[1][0], "Período: 01/10/2026 a 30/11/2026");
    }
  });
  it("os números batem com os cálculos das telas", () => {
    const fluxo = buildReport("fluxo", input).rows;
    assert.deepEqual(fluxo.at(-1), ["nov/26", 0, 500, 300, 1000, 1200]);
    const cat = buildReport("despesas-categoria", input).rows;
    assert.deepEqual(cat.at(-1), ["Total", 350, 100]);
    const pagar = buildReport("contas-pagar", input).rows;
    assert.equal(pagar.at(-1)![8], 600);
  });
});

describe("Gestão Financeira — orçamento e evolução por área", () => {
  const soft = entry({ kind: "expense", amount: 1000, allocations: [{ costCenterId: "tec", share: 60 }, { costCenterId: "com", share: 40 }] });
  const moves = [pay(soft, 1000, "2026-11-10"), pay(soft, 500, "2026-10-10")];
  const centers = [
    { id: "tec", name: "Tecnologia", isActive: true, suggested: true, monthlyBudget: 700 },
    { id: "com", name: "Comercial", isActive: true, suggested: true, monthlyBudget: 300 },
    { id: "adm", name: "Administração", isActive: true, suggested: true, monthlyBudget: null },
  ];
  it("orçado × utilizado por área, pela divisão de cada lançamento", () => {
    const r = areaBudgetStatus({ costCenters: centers, entries: [soft], movements: moves, from: "2026-11-01", to: "2026-11-30", today: "2026-12-05" });
    assert.deepEqual(r.map((x) => [x.name, x.budget, x.spent, x.status]), [["Comercial", 300, 400, "estourou"], ["Tecnologia", 700, 600, "atencao"]]);
  });
  it("evolução mês a mês por área", () => {
    const r = costCenterSeries([soft], moves, centers, ["2026-10", "2026-11"]);
    assert.deepEqual(r.map((x) => [x.name, x.values, x.total]), [["Tecnologia", [300, 600], 900], ["Comercial", [200, 400], 600]]);
  });
});
