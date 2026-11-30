import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { availableTemplates, firstName, renderTemplate, type MessageContext } from "../../utils/message-templates.ts";

const base: MessageContext = {
  clientName: "Carlos Eduardo Martins",
  senderName: "Ana Souza",
  today: "2026-11-29",
  nextInstallment: { number: 15, dueDate: "2026-12-05", amount: 2100, contractLabel: "Grupo 10 · cota 123" },
  documents: [{ name: "RG", expiresAt: "2026-12-20" }],
  birthDate: "1980-11-29",
};

describe("Mensagens prontas", () => {
  it("primeiro nome", () => assert.equal(firstName("  Carlos Eduardo "), "Carlos"));
  it("só os modelos que fazem sentido", () => {
    assert.deepEqual(availableTemplates(base), ["parcela", "documento", "aniversario", "contato"]);
    assert.deepEqual(availableTemplates({ ...base, nextInstallment: null, documents: [], birthDate: null }), ["contato"]);
  });
  it("vencimento com número, data, valor e assinatura", () => {
    const t = renderTemplate("parcela", base);
    assert.ok(t.startsWith("Olá, Carlos!"));
    assert.ok(t.includes("parcela 15") && t.includes("05/12/2026") && t.includes("R$") && t.includes("2.100,00"));
    assert.ok(t.endsWith("Ana Souza — Primo Invest"));
  });
  it("documento lista os itens; sem remetente assina pela equipe", () => {
    const t = renderTemplate("documento", { ...base, senderName: null });
    assert.ok(t.includes("• RG (vence em 20/12/2026)"));
    assert.ok(t.endsWith("Equipe Primo Invest"));
  });
});
