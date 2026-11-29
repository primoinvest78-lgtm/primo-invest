import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  accountBalance,
  addMonths,
  byCategory,
  dueWithin,
  isOverdue,
  lastMonths,
  monthlySeries,
  periodTotals,
  projection,
  totalBalance,
  variation,
  balanceAt,
  cashFlow,
  monthsBetween,
  resultStatement,
  settledWithoutAccount,
  yearMonths,
  type FinanceAccount,
  type FinanceEntry,
} from "../../utils/finance.ts";
import { csvDate, toCsv } from "../../utils/csv.ts";

const acc: FinanceAccount = { id: "a1", name: "Banco", kind: "bank", bankName: null, openingBalance: 1000, openingDate: "2026-11-01", isActive: true };

function entry(p: Partial<FinanceEntry>): FinanceEntry {
  return {
    id: Math.random().toString(36), kind: "expense", description: "x", categoryId: "c", categoryName: "Aluguel",
    accountId: "a1", accountName: "Banco", amount: 100, dueDate: "2026-11-10", status: "planned", settledOn: null,
    settledAmount: null, counterparty: null, clientId: null, contractId: null, documentId: null, recurrenceGroupId: null,
    recurrenceIndex: null, notes: null, cancelReason: null, createdAt: "2026-11-01T00:00:00Z", ...p,
  };
}

const entries: FinanceEntry[] = [
  entry({ kind: "income", categoryName: "Serviços", amount: 500, status: "settled", settledOn: "2026-11-05", settledAmount: 500 }),
  entry({ kind: "expense", categoryName: "Aluguel", amount: 300, status: "settled", settledOn: "2026-11-08", settledAmount: 300 }),
  entry({ kind: "expense", categoryName: "Tecnologia", amount: 50, status: "settled", settledOn: "2026-10-20", settledAmount: 50 }),
  entry({ kind: "expense", categoryName: "Aluguel", amount: 300, status: "planned", dueDate: "2026-11-20" }),
  entry({ kind: "income", categoryName: "Serviços", amount: 800, status: "planned", dueDate: "2026-11-25" }),
  entry({ kind: "expense", categoryName: "Pessoal", amount: 999, status: "cancelled", cancelReason: "lançado em duplicidade" }),
  entry({ kind: "expense", categoryName: "Aluguel", amount: 300, status: "planned", dueDate: "2026-11-15" }),
];

describe("Financeiro — datas", () => {
  it("soma meses respeitando o fim do mês", () => {
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
    assert.equal(addMonths("2026-03-10", -3), "2025-12-10");
  });
  it("últimos meses em ordem", () => {
    assert.deepEqual(lastMonths("2026-11-28", 3), ["2026-09", "2026-10", "2026-11"]);
  });
});

describe("Financeiro — saldos e séries", () => {
  it("saldo da conta = inicial + baixas desde a data inicial (cancelado e previsto não contam)", () => {
    // 1000 + 500 − 300; a baixa de outubro é anterior à data inicial
    assert.equal(accountBalance(acc, entries), 1200);
    assert.equal(totalBalance([acc], entries), 1200);
  });
  it("série mensal separa realizado (pela baixa) e previsto (pelo vencimento)", () => {
    const [oct, nov] = monthlySeries(entries, ["2026-10", "2026-11"]);
    assert.equal(oct.expense, 50);
    assert.equal(nov.income, 500);
    assert.equal(nov.expense, 300);
    assert.equal(nov.result, 200);
    assert.equal(nov.plannedExpense, 600);
    assert.equal(nov.plannedIncome, 800);
  });
  it("categorias pelo realizado, maior primeiro", () => {
    assert.deepEqual(byCategory(entries, "expense"), [
      { name: "Aluguel", total: 300 },
      { name: "Tecnologia", total: 50 },
    ]);
  });
  it("totais do período e variação", () => {
    assert.deepEqual(periodTotals(entries, "2026-11-01", "2026-11-30"), { income: 500, expense: 300, result: 200 });
    assert.equal(variation(150, 100), 50);
    assert.equal(variation(10, 0), null);
  });
});

describe("Financeiro — resultado gerencial (Etapa 4b)", () => {
  it("pelo pagamento: só baixados, pela data da baixa, linhas por categoria", () => {
    const r = resultStatement(entries, ["2026-10", "2026-11"], "cash", ["Serviços", "Aluguel", "Tecnologia"]);
    assert.deepEqual(r.income, [{ name: "Serviços", values: [0, 500], total: 500 }]);
    assert.deepEqual(r.expense.map((x) => x.name), ["Aluguel", "Tecnologia"]);
    assert.deepEqual(r.totalExpense, [50, 300]);
    assert.deepEqual(r.result, [-50, 200]);
    assert.deepEqual(r.margin, [null, 40]);
    assert.equal(r.sumResult, 150);
    assert.equal(r.sumMargin, 30);
  });
  it("pelo vencimento: inclui em aberto, nunca o cancelado", () => {
    const r = resultStatement(entries, ["2026-11"], "accrual");
    // receitas 500 + 800; despesas 300 + 300 + 300 + 50 (Tecnologia vence em 10/11,
    // embora paga em 20/10); o cancelado de 999 fica fora
    assert.equal(r.totalIncome[0], 1300);
    assert.equal(r.totalExpense[0], 950);
    assert.equal(r.result[0], 350);
  });
});

describe("Financeiro — fluxo de caixa (Etapa 4b)", () => {
  it("saldo inicial + entradas − saídas + contas novas = saldo final", () => {
    const [oct, nov] = cashFlow([acc], entries, ["2026-10", "2026-11"]);
    // outubro: a conta ainda não existia
    assert.deepEqual([oct.opening, oct.income, oct.expense, oct.closing], [0, 0, 0, 0]);
    // novembro: abre com 1000, entra 500, sai 300
    assert.equal(nov.opening, 0);
    assert.equal(nov.newAccounts, 1000);
    assert.equal(nov.income, 500);
    assert.equal(nov.expense, 300);
    assert.equal(nov.closing, 1200);
    assert.equal(balanceAt([acc], entries, "2026-10-31"), 0);
  });
  it("baixa sem conta é contada no aviso", () => {
    const list = [...entries, entry({ accountId: null, status: "settled", settledOn: "2026-11-09", settledAmount: 10 })];
    assert.equal(settledWithoutAccount(list, "2026-11-01", "2026-11-30"), 1);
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

describe("Financeiro — vencimentos e projeção", () => {
  it("atrasado e a vencer", () => {
    const today = "2026-11-18";
    assert.equal(entries.filter((e) => isOverdue(e, today)).length, 1); // o de 15/11
    assert.equal(dueWithin(entries, today, 7).length, 2); // 20/11 e 25/11
    assert.equal(dueWithin(entries, today, 7, "income").length, 1);
  });
  it("projeção parte do saldo de hoje e soma o que está em aberto (atrasado entra na 1ª semana)", () => {
    const p = projection([acc], entries, "2026-11-18", 2);
    assert.equal(p[0].balance, 1200);
    // semana 1 (19–25/11): −300 (atrasado 15/11) −300 (20/11) +800 (25/11)
    assert.equal(p[1].balance, 1400);
    assert.equal(p[2].balance, 1400);
  });
});
