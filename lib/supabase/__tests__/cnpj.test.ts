import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatCnpj, isValidCnpj } from "../../utils/cnpj.ts";

describe("CNPJ da administradora", () => {
  it("aceita CNPJ válido com ou sem pontuação", () => {
    assert.equal(isValidCnpj("11.222.333/0001-81"), true);
    assert.equal(isValidCnpj("11222333000181"), true);
  });
  it("recusa dígito verificador errado, tamanho errado e números repetidos", () => {
    assert.equal(isValidCnpj("11.222.333/0001-82"), false);
    assert.equal(isValidCnpj("1122233300018"), false);
    assert.equal(isValidCnpj("00000000000000"), false);
  });
  it("formata para exibição", () => {
    assert.equal(formatCnpj("11222333000181"), "11.222.333/0001-81");
  });
});
