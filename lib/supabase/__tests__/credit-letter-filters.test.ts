import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyCreditLetterFilters,
  DEFAULT_CREDIT_LETTER_FILTERS,
  paginate,
  sortCreditLetters,
  type CreditLetterRow,
} from "../../utils/credit-letter-filters.ts";

function row(over: Partial<CreditLetterRow>): CreditLetterRow {
  return {
    id: "x", clientName: "Ana Souza", clientId: "c1", clientDocument: "123.456.789-00",
    administratorName: "Administradora Exemplo", consortiumType: "Imóvel", contractNumber: "CT-1",
    groupNumber: "10", quotaNumber: "123", quotaIdentifier: null, assetDescription: null,
    status: "active", creditAmount: 100000, paidInstallments: 10, totalInstallments: 100,
    isContemplated: false, isCurrent: true, financialDataStale: false, lastUpdate: "2026-11-01",
    responsibleName: null, latestStatement: null, ...over,
  };
}

const rows = [
  row({ id: "a" }),
  row({ id: "b", clientName: "Bruno Lima", clientDocument: "12.345.678/0001-90", administratorName: "Administradora Exemplo B",
    isContemplated: true, status: "contemplated", creditAmount: 300000, latestStatement: { updatedCredit: 310000, outstandingBalance: 90000 } }),
  row({ id: "c", status: "transferred", isCurrent: false }),
  row({ id: "d", clientName: "José Ávila", financialDataStale: true, creditAmount: null }),
];

describe("Carteira de Cartas — filtros", () => {
  it("por padrão esconde cartas transferidas/canceladas", () => {
    assert.deepEqual(applyCreditLetterFilters(rows, DEFAULT_CREDIT_LETTER_FILTERS).map((r) => r.id), ["a", "b", "d"]);
  });
  it("filtrar pela situação 'Transferida' mostra o titular anterior", () => {
    assert.deepEqual(applyCreditLetterFilters(rows, { ...DEFAULT_CREDIT_LETTER_FILTERS, status: "transferred" }).map((r) => r.id), ["c"]);
  });
  it("busca CPF/CNPJ com ou sem pontuação", () => {
    assert.deepEqual(applyCreditLetterFilters(rows, { ...DEFAULT_CREDIT_LETTER_FILTERS, search: "12345678000190" }).map((r) => r.id), ["b"]);
    assert.deepEqual(applyCreditLetterFilters(rows, { ...DEFAULT_CREDIT_LETTER_FILTERS, search: "456.789" }).map((r) => r.id), ["a", "d"]);
  });
  it("busca ignora acentos e maiúsculas", () => {
    assert.deepEqual(applyCreditLetterFilters(rows, { ...DEFAULT_CREDIT_LETTER_FILTERS, search: "jose avila" }).map((r) => r.id), ["d"]);
  });
  it("contemplada / não contemplada e dados desatualizados", () => {
    assert.deepEqual(applyCreditLetterFilters(rows, { ...DEFAULT_CREDIT_LETTER_FILTERS, contemplation: "yes" }).map((r) => r.id), ["b"]);
    assert.deepEqual(applyCreditLetterFilters(rows, { ...DEFAULT_CREDIT_LETTER_FILTERS, financial: "stale" }).map((r) => r.id), ["d"]);
  });
});

describe("Carteira de Cartas — situação operacional", () => {
  const ops = [
    row({ id: "t", transferPending: true }),
    row({ id: "d", documentationIncomplete: true }),
    row({ id: "e", isClosed: true, status: "settled" }),
  ];
  it("transferência pendente, documentação incompleta e operação encerrada", () => {
    assert.deepEqual(applyCreditLetterFilters(ops, { ...DEFAULT_CREDIT_LETTER_FILTERS, operational: "transfer_pending" }).map((r) => r.id), ["t"]);
    assert.deepEqual(applyCreditLetterFilters(ops, { ...DEFAULT_CREDIT_LETTER_FILTERS, operational: "documentation_incomplete" }).map((r) => r.id), ["d"]);
    assert.deepEqual(applyCreditLetterFilters(ops, { ...DEFAULT_CREDIT_LETTER_FILTERS, operational: "closed" }).map((r) => r.id), ["e"]);
  });
});

describe("Carteira de Cartas — ordenação e paginação", () => {
  it("ordena por crédito e deixa sem valor no fim nos dois sentidos", () => {
    assert.deepEqual(sortCreditLetters(rows, "credit", "desc").map((r) => r.id), ["b", "a", "c", "d"]);
    assert.deepEqual(sortCreditLetters(rows, "credit", "asc").map((r) => r.id).at(-1), "d");
  });
  it("ordena por cliente sem diferenciar acentos", () => {
    assert.deepEqual(sortCreditLetters(rows, "client", "asc").map((r) => r.clientName)[0], "Ana Souza");
  });
  it("paginação limita a página ao intervalo válido", () => {
    const p = paginate([1, 2, 3, 4, 5], 9, 2);
    assert.deepEqual(p, { items: [5], page: 3, pages: 3 });
    assert.deepEqual(paginate([], 1, 20), { items: [], page: 1, pages: 1 });
  });
});
