import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { contemplationJourney } from "../../utils/contemplation-journey.ts";

const states = (r: ReturnType<typeof contemplationJourney>) => r.stages.map((s) => s.state[0]).join("");

describe("Jornada da contemplação — 8 etapas", () => {
  it("sem contemplação: nada concluído, nenhuma etapa 'atual' e nenhuma data prometida", () => {
    const r = contemplationJourney({ engine: null, documented: null, creditOperationStatus: null });
    assert.equal(states(r), "pppppppp");
    assert.equal(r.summary, "Não contemplada");
    assert.equal(r.contemplated, false);
  });

  it("motor: resultado aguardando verificação → publicado, mas não conferido", () => {
    const r = contemplationJourney({
      engine: { lotterySource: "Loteria Federal", lotteryVerification: "PENDING", contemplationStatus: "SELECTED" },
      documented: null, creditOperationStatus: null,
    });
    assert.equal(states(r), "dcdppppp"); // publicado ok, conferência pendente (atual), identificada ok
    assert.match(r.origin, /conferência/);
    assert.match(r.origin, /não substitui/);
  });

  it("motor homologado e crédito aprovado", () => {
    const r = contemplationJourney({
      engine: { lotterySource: "Loteria Federal", lotteryVerification: "VERIFIED", contemplationStatus: "HOMOLOGATED" },
      documented: null, creditOperationStatus: "APPROVED",
    });
    assert.equal(states(r), "dddddddc");
  });

  it("contemplação cancelada no motor não conta", () => {
    const r = contemplationJourney({
      engine: { lotterySource: null, lotteryVerification: "VERIFIED", contemplationStatus: "CANCELLED" },
      documented: null, creditOperationStatus: null,
    });
    assert.equal(r.contemplated, false);
  });

  it("informada pelo vendedor sem documentos: só identificada, sem comprovação", () => {
    const r = contemplationJourney({
      engine: null,
      documented: { source: "SELLER_INFORMED", contemplationStatus: "INFORMED", hasMinutes: false, hasDeclaration: false, usageStatus: "NOT_STARTED" },
      creditOperationStatus: null,
    });
    assert.equal(states(r), "cpdppppp");
    assert.match(r.origin, /sem comprovação/);
  });

  it("confirmada pela administradora e crédito utilizado", () => {
    const r = contemplationJourney({
      engine: null,
      documented: { source: "ADMINISTRATOR_DECLARATION", contemplationStatus: "CONFIRMED_BY_ADMINISTRATOR", hasMinutes: true, hasDeclaration: true, usageStatus: "USED" },
      creditOperationStatus: null,
    });
    assert.equal(states(r), "dddddddd");
    assert.equal(r.summary, "Crédito utilizado");
  });

  it("marcada só no cadastro do contrato: identificada, mas sem resultado nem comprovação", () => {
    const r = contemplationJourney({ engine: null, documented: null, contractMarkedContemplated: true, creditOperationStatus: null });
    assert.equal(states(r), "cpdppppp");
    assert.equal(r.contemplated, true);
    assert.match(r.origin, /cadastro do contrato/);
  });

  it("divergência aparece no resumo", () => {
    const r = contemplationJourney({
      engine: null,
      documented: { source: "ASSEMBLY_MINUTES", contemplationStatus: "DIVERGENT", hasMinutes: true, hasDeclaration: false, usageStatus: "NOT_STARTED" },
      creditOperationStatus: null,
    });
    assert.equal(r.summary, "Com divergência");
    assert.equal(r.divergent, true);
  });
});
