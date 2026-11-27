import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildPayload, emptyNewOperationForm, matchClient, stepsFor, validateStep } from "../../utils/new-operation.ts";

const TODAY = "2026-11-28";
const filled = {
  ...emptyNewOperationForm(TODAY),
  clientId: "c1", operationType: "NEW_ADHESION" as const, originChannel: "DIRECT", administratorId: "a1",
  consortiumType: "Imóveis", groupNumber: "1234", quotaNumber: "056", creditAmount: "250.000,00",
  totalInstallments: "200", paidInstallments: "10", installmentAmount: "1.450,90",
};

describe("Nova Operação — etapas", () => {
  it("cota contemplada tem a etapa extra de contemplação", () => {
    assert.deepEqual(stepsFor(filled), ["client", "type", "administrator", "letter", "review"]);
    assert.ok(stepsFor({ ...filled, operationType: "CONTEMPLATED_PURCHASE" }).includes("contemplation"));
  });

  it("cada etapa só avança com o obrigatório preenchido", () => {
    const empty = emptyNewOperationForm(TODAY);
    assert.deepEqual(validateStep("client", empty, TODAY), ["Selecione o cliente."]);
    assert.equal(validateStep("type", empty, TODAY).length, 2);
    assert.equal(validateStep("administrator", empty, TODAY).length, 2);
    for (const step of ["client", "type", "administrator", "letter"] as const) {
      assert.deepEqual(validateStep(step, filled, TODAY), [], step);
    }
  });

  it("recusa parcelas pagas acima do total, dia de vencimento inválido e lance embutido maior que o lance", () => {
    const errors = validateStep("letter", { ...filled, paidInstallments: "201", installmentDueDay: "40", stBidAmount: "10", stEmbeddedBidAmount: "20" }, TODAY);
    assert.ok(errors.includes("Parcelas pagas não podem passar do total."));
    assert.ok(errors.includes("Dia de vencimento deve estar entre 1 e 31."));
    assert.ok(errors.includes("O lance embutido não pode ser maior que o lance."));
  });

  it("recusa datas futuras", () => {
    assert.ok(validateStep("letter", { ...filled, startDate: "2027-01-01" }, TODAY).includes("A data de adesão não pode ser futura."));
  });

  it("contemplação exige data, forma e fonte", () => {
    const f = { ...filled, operationType: "CONTEMPLATED_PURCHASE" as const };
    assert.equal(validateStep("contemplation", f, TODAY).length, 3);
    assert.deepEqual(validateStep("contemplation", { ...f, ctDate: "2026-10-01", ctMethod: "BID", ctSource: "ASSEMBLY_MINUTES" }, TODAY), []);
  });
});

describe("Nova Operação — dados enviados", () => {
  it("converte números digitados e não cria extrato sem valores", () => {
    const p = buildPayload(filled);
    assert.equal(p.creditAmount, 250000);
    assert.equal(p.installmentAmount, 1450.9);
    assert.equal(p.paidInstallments, 10);
    assert.equal(p.statement, null);
    assert.equal(p.contemplation, null);
  });
  it("valores atuais viram o primeiro extrato com data e fonte", () => {
    const p = buildPayload({ ...filled, stUpdatedCredit: "262.000", stOutstandingBalance: "150000" });
    assert.deepEqual(
      { ref: p.statement?.referenceDate, src: p.statement?.source, upd: p.statement?.updatedCredit, bal: p.statement?.outstandingBalance },
      { ref: TODAY, src: "ADMINISTRATOR_STATEMENT", upd: 262000, bal: 150000 },
    );
  });
  it("busca cliente por nome sem acento ou por CPF", () => {
    const c = { fullName: "José Ávila", document: "123.456.789-00" };
    assert.equal(matchClient(c, "jose avila"), true);
    assert.equal(matchClient(c, "12345678900"), true);
    assert.equal(matchClient(c, "maria"), false);
  });
});
