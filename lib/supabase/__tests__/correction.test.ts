import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isCorrection } from "../../utils/correction.ts";

describe("Correção com motivo — detecção no formulário", () => {
  it("preencher campo vazio não é correção", () => {
    assert.equal(isCorrection({ contract_number: null }, { contract_number: "CT-1" }), false);
    assert.equal(isCorrection({ contract_number: "" }, { contract_number: "CT-1" }), false);
  });

  it("alterar valor preenchido é correção; apagar também", () => {
    assert.equal(isCorrection({ credit_amount: 300000 }, { credit_amount: "320000" }), true);
    assert.equal(isCorrection({ quota_number: "5" }, { quota_number: "" }), true);
  });

  it("mesmo número em formato diferente não é correção", () => {
    assert.equal(isCorrection({ credit_amount: 300000 }, { credit_amount: "300000.00" }), false);
    assert.equal(isCorrection({ group_number: "0123" }, { group_number: "0123" }), false);
  });

  it("campos de andamento não exigem motivo", () => {
    assert.equal(isCorrection({ status: "active", paid_installments: 0 }, { status: "contemplated", paid_installments: "3" }, ["status", "paid_installments"]), false);
  });
});
