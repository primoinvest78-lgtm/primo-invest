import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { auditContractId, auditDiff, formatAuditValue } from "../../utils/credit-letter-history.ts";

describe("Histórico e Auditoria — comparação antes → depois", () => {
  it("mostra só o que mudou, com nome em português, ignorando campos técnicos", () => {
    const d = auditDiff(
      { id: "1", status: "active", notes: null, updated_at: "a", credit_amount: 100 },
      { id: "1", status: "contemplated", notes: "Ata recebida", updated_at: "b", credit_amount: 100 },
    );
    assert.deepEqual(d.map((c) => c.label), ["Situação", "Observações"]);
    assert.equal(d[0].before, "Ativa");
    assert.equal(d[0].after, "Contemplada");
    assert.equal(d[1].before, "—");
  });

  it("criação mostra os valores preenchidos; exclusão mostra o que existia", () => {
    assert.ok(auditDiff(null, { id: "1", amount: 2100, notes: null }).some((c) => c.label === "Valor" && c.after === "2100"));
    assert.ok(!auditDiff(null, { id: "1", notes: null }).some((c) => c.field === "notes"));
    assert.ok(auditDiff({ id: "1", amount: 2100 }, null).some((c) => c.before === "2100" && c.after === "—"));
  });

  it("valores booleanos e vazios legíveis", () => {
    assert.equal(formatAuditValue(true), "Sim");
    assert.equal(formatAuditValue(""), "—");
    assert.equal(formatAuditValue("8e44529a-3f7b-4233-b86d-77d9e461bbb7"), "vinculado");
    assert.ok(!auditDiff(null, { storage_path: "org/x.pdf", name: "x" }).some((c) => c.field === "storage_path"));
  });

  it("descobre a carta do registro", () => {
    assert.equal(auditContractId("consortium_contracts", "c1", null, {}), "c1");
    assert.equal(auditContractId("consortium_statements", "s1", null, { contract_id: "c2" }), "c2");
    assert.equal(auditContractId("documents", "d1", { consortium_contract_id: "c3" }, null), "c3");
    assert.equal(auditContractId("documents", "d1", null, {}), null);
  });
});
