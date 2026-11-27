import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseNumberBR } from "../../utils/parse-number-br.ts";

describe("parseNumberBR — valores digitados", () => {
  it("formato brasileiro", () => {
    assert.equal(parseNumberBR("1.234,56"), 1234.56);
    assert.equal(parseNumberBR("1234,5"), 1234.5);
    assert.equal(parseNumberBR("R$ 2.500"), 2500);
    assert.equal(parseNumberBR("1.234.567"), 1234567);
  });
  it("formato do sistema (valor já gravado, ponto decimal)", () => {
    assert.equal(parseNumberBR("1234.56"), 1234.56);
    assert.equal(parseNumberBR("99000.5"), 99000.5);
    assert.equal(parseNumberBR("100000"), 100000);
  });
  it("vazio vira nulo e texto inválido vira NaN", () => {
    assert.equal(parseNumberBR("  "), null);
    assert.ok(Number.isNaN(parseNumberBR("abc") as number));
  });
});
