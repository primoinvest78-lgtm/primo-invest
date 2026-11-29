import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  commissionView,
  monthlyCommissions,
  previewAmount,
  ruleTargetLabel,
  ruleValueLabel,
  summaryByMember,
  totalsByView,
  type Commission,
} from "../../utils/commissions.ts";

function cm(p: Partial<Commission>): Commission {
  return {
    id: Math.random().toString(36), contractId: "k", contractLabel: "Grupo 1 · cota 2", clientName: "Cliente", memberUserId: "u1",
    memberName: "Ana", ruleId: "r", ruleName: "Regra", referenceDate: "2026-11-10", baseAmount: 100000, calcType: "percent",
    percent: 1, amount: 1000, status: "pending", financeEntryId: null, entryStatus: null, entryDueDate: null, entrySettledOn: null,
    cancelReason: null, ...p,
  };
}

const list = [
  cm({ amount: 1000 }),
  cm({ amount: 500, status: "approved", financeEntryId: "e1", entryStatus: "planned" }),
  cm({ amount: 300, status: "approved", financeEntryId: "e2", entryStatus: "settled", memberUserId: "u2", memberName: "Bruno" }),
  cm({ amount: 200, status: "approved", financeEntryId: "e3", entryStatus: "cancelled" }),
  cm({ amount: 999, status: "cancelled", cancelReason: "regra errada no cálculo" }),
  cm({ amount: 50, referenceDate: "2026-10-05", memberUserId: "u2", memberName: "Bruno" }),
];

describe("Comissões — situação", () => {
  it("junta a comissão e o lançamento do Financeiro", () => {
    assert.deepEqual(list.map(commissionView), ["pending", "approved", "paid", "reversed", "cancelled", "pending"]);
  });
  it("totais por situação", () => {
    const t = totalsByView(list);
    assert.equal(t.pending, 1050);
    assert.equal(t.approved, 500);
    assert.equal(t.paid, 300);
    assert.equal(t.reversed, 200);
    assert.equal(t.cancelled, 999);
  });
});

describe("Comissões — resumos", () => {
  it("por pessoa, sem canceladas e estornadas", () => {
    const s = summaryByMember(list);
    assert.equal(s[0].memberName, "Ana");
    assert.deepEqual([s[0].pending, s[0].approved, s[0].paid, s[0].count], [1000, 500, 0, 2]);
    assert.deepEqual([s[1].pending, s[1].paid, s[1].count], [50, 300, 2]);
  });
  it("série mensal pela data da operação", () => {
    const [oct, nov] = monthlyCommissions(list, ["2026-10", "2026-11"]);
    assert.equal(oct.pending, 50);
    assert.deepEqual([nov.pending, nov.approved, nov.paid], [1000, 500, 300]);
  });
});

describe("Comissões — regras", () => {
  it("prévia igual ao banco (centavos arredondados)", () => {
    assert.equal(previewAmount({ calcType: "percent", percent: 1.5, fixedAmount: null }, 123456.78), 1851.85);
    assert.equal(previewAmount({ calcType: "fixed", percent: null, fixedAmount: 300 }, 999999), 300);
  });
  it("textos da regra", () => {
    assert.equal(ruleTargetLabel({ memberUserId: null, memberRole: null }, {}), "Toda a equipe");
    assert.equal(ruleTargetLabel({ memberUserId: null, memberRole: "advisor" }, {}), "Perfil Assessor");
    assert.equal(ruleTargetLabel({ memberUserId: "u1", memberRole: null }, { u1: "Ana" }), "Ana");
    assert.equal(ruleValueLabel({ calcType: "percent", percent: 1.5, fixedAmount: null }), "1,5% do crédito");
  });
});
