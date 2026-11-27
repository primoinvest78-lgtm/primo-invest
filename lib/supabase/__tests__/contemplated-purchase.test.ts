import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { assessContemplatedPurchase, type DocumentedContemplationInput } from "../../utils/contemplated-purchase.ts";

const TODAY = "2026-11-28";
const complete: DocumentedContemplationInput = {
  source: "ADMINISTRATOR_DECLARATION",
  contemplationStatus: "CONFIRMED_BY_ADMINISTRATOR",
  transferStatus: "CONFIRMED",
  verificationStatus: "TRANSFER_CONFIRMED",
  updatedCredit: 262000,
  outstandingBalance: 150000,
  minutesDocumentId: "ata",
  administratorDeclarationDocumentId: "decl",
  statementDocumentId: "ext",
  transferApprovalDocumentId: "transf",
  guaranteesNotes: "Alienação fiduciária do imóvel exigida.",
};
const goodStatement = { referenceDate: "2026-11-20", confidence: "CONFIRMED", updatedCredit: 262000, outstandingBalance: 150000, evidenceDocumentId: "ext" };
const codes = (a: { code: string }[]) => a.map((x) => x.code).sort();

describe("Cota contemplada adquirida — verificação", () => {
  it("documentação completa e valores conferidos: nenhum alerta", () => {
    assert.deepEqual(assessContemplatedPurchase(complete, goodStatement, 0, TODAY), []);
  });

  it("promessa do vendedor sem documentos gera os alertas críticos", () => {
    const alerts = assessContemplatedPurchase(
      { ...complete, source: "SELLER_INFORMED", contemplationStatus: "INFORMED", minutesDocumentId: null, administratorDeclarationDocumentId: null, transferStatus: "PENDING" },
      goodStatement, 0, TODAY,
    );
    assert.deepEqual(codes(alerts), ["missing_administrator_confirmation", "missing_minutes", "seller_informed_only", "transfer_pending"]);
  });

  it("valor informado diferente do extrato (acima de 1%) é divergência", () => {
    const alerts = assessContemplatedPurchase({ ...complete, outstandingBalance: 140000 }, goodStatement, 0, TODAY);
    assert.deepEqual(codes(alerts), ["value_divergence"]);
  });

  it("diferença de centavos não é divergência", () => {
    assert.deepEqual(assessContemplatedPurchase({ ...complete, outstandingBalance: 150000.5 }, goodStatement, 0, TODAY), []);
  });

  it("extrato antigo, sem extrato, saldo não confirmado e parcelas vencidas", () => {
    assert.deepEqual(codes(assessContemplatedPurchase(complete, { ...goodStatement, referenceDate: "2026-08-01" }, 0, TODAY)), ["statement_outdated"]);
    assert.deepEqual(codes(assessContemplatedPurchase(complete, null, 0, TODAY)), ["statement_missing"]);
    assert.deepEqual(codes(assessContemplatedPurchase(complete, { ...goodStatement, confidence: "ESTIMATED" }, 0, TODAY)), ["balance_unconfirmed"]);
    assert.deepEqual(codes(assessContemplatedPurchase(complete, goodStatement, 2, TODAY)), ["overdue_installments"]);
  });

  it("garantias não esclarecidas", () => {
    assert.deepEqual(codes(assessContemplatedPurchase({ ...complete, guaranteesNotes: "  " }, goodStatement, 0, TODAY)), ["guarantees_unclear"]);
  });
});
