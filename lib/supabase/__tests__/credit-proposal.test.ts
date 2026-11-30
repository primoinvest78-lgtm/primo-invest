import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { nextStatuses, simulate, simulationProblems } from "../../utils/credit-proposal.ts";

describe("Proposta de carta — simulação", () => {
  it("mesma conta do banco (ensaio 5a): 100.000, 100 meses, 15% + 2% + R$ 30", () => {
    const r = simulate({ creditAmount: 100000, termMonths: 100, adminFeePct: 15, reserveFundPct: 2, insuranceMonthly: 30 });
    assert.equal(r.installment, 1200);
    assert.equal(r.total, 120000);
    assert.equal(r.commonFundMonthly, 1000);
    assert.equal(r.adminFeeMonthly, 150);
    assert.equal(r.reserveFundMonthly, 20);
    assert.equal(r.extraCost, 20000);
    assert.equal(r.extraCostPct, 20);
  });
  it("200.000 recalcula como no banco (2.370,00)", () => {
    assert.equal(simulate({ creditAmount: 200000, termMonths: 100, adminFeePct: 15, reserveFundPct: 2, insuranceMonthly: 30 }).installment, 2370);
  });
  it("valida os campos", () => {
    assert.deepEqual(simulationProblems({ creditAmount: 0, termMonths: 0, adminFeePct: -1, reserveFundPct: 0, insuranceMonthly: 0 }).length, 3);
    assert.deepEqual(simulationProblems({ creditAmount: 1, termMonths: 12, adminFeePct: 0, reserveFundPct: 0, insuranceMonthly: 0 }), []);
  });
  it("situações seguintes", () => {
    assert.deepEqual(nextStatuses("draft"), ["sent", "cancelled"]);
    assert.deepEqual(nextStatuses("sent"), ["accepted", "rejected", "cancelled"]);
    assert.deepEqual(nextStatuses("accepted"), []);
  });
});
