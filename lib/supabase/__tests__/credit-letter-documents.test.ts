import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { documentChecklist, documentationIncomplete } from "../../utils/credit-letter-documents.ts";

describe("Documentos da carta — checklist", () => {
  it("cota contemplada sem ata é documentação incompleta (documento obrigatório ausente)", () => {
    const present = ["CONTRACT", "REGULATION", "STATEMENT", "ADMINISTRATOR_DECLARATION", "BALANCE_STATEMENT", "USAGE_CONDITIONS"];
    assert.equal(documentationIncomplete("CONTEMPLATED_PURCHASE", present), true);
    const missing = documentChecklist("CONTEMPLATED_PURCHASE", present).filter((i) => i.required && !i.present).map((i) => i.type);
    assert.deepEqual(missing, ["ASSEMBLY_MINUTES"]);
  });

  it("cota contemplada com todos os obrigatórios fica completa; 'conforme o caso' não trava", () => {
    const present = ["CONTRACT", "REGULATION", "STATEMENT", "ASSEMBLY_MINUTES", "ADMINISTRATOR_DECLARATION", "BALANCE_STATEMENT", "USAGE_CONDITIONS"];
    assert.equal(documentationIncomplete("CONTEMPLATED_PURCHASE", present), false);
  });

  it("nova adesão exige contrato e regulamento", () => {
    assert.equal(documentationIncomplete("NEW_ADHESION", ["CONTRACT"]), true);
    assert.equal(documentationIncomplete("NEW_ADHESION", ["CONTRACT", "REGULATION"]), false);
  });

  it("carta antiga sem tipo de operação exige só o contrato", () => {
    assert.equal(documentationIncomplete(null, []), true);
    assert.equal(documentationIncomplete(null, ["CONTRACT"]), false);
  });
});
