import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installmentSummary, isInstallmentOverdue } from "../../utils/client-portal.ts";

const base = { paidAmount: null, paidAt: null };

describe("Área do Cliente — resumo das parcelas", () => {
  const today = "2026-11-28";
  const items = [
    { ...base, installmentNumber: 1, dueDate: "2026-09-10", amount: 1000, status: "paid", paidAmount: 1000, paidAt: "2026-09-10" },
    { ...base, installmentNumber: 2, dueDate: "2026-10-10", amount: 1000, status: "pending" },
    { ...base, installmentNumber: 3, dueDate: "2026-11-10", amount: 1000, status: "overdue" },
    { ...base, installmentNumber: 4, dueDate: "2026-12-10", amount: 1000, status: "pending" },
    { ...base, installmentNumber: 5, dueDate: "2027-01-10", amount: 1000, status: "pending" },
  ];

  it("vencida e não paga conta como atraso, mesmo sem status 'em atraso'", () => {
    assert.equal(isInstallmentOverdue(items[1], today), true);
    assert.equal(isInstallmentOverdue(items[0], today), false);
    assert.equal(isInstallmentOverdue(items[3], today), false);
  });

  it("totais, atrasos e a próxima a vencer", () => {
    const s = installmentSummary(items, today);
    assert.equal(s.total, 5);
    assert.equal(s.paid, 1);
    assert.equal(s.paidAmount, 1000);
    assert.equal(s.overdue, 2);
    assert.equal(s.overdueAmount, 2000);
    assert.equal(s.next?.installmentNumber, 4);
  });

  it("sem parcelas: tudo zerado e nenhuma próxima", () => {
    const s = installmentSummary([], today);
    assert.equal(s.total, 0);
    assert.equal(s.next, null);
  });
});
