import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { computeSuitability, missingAnswers, profileFor, SUITABILITY_QUESTIONS, validUntil } from "../../utils/suitability.ts";

const all = (v: number) => Object.fromEntries(SUITABILITY_QUESTIONS.map((q) => [q.id, v]));

describe("Suitability — nota e perfil", () => {
  it("tudo no mínimo = 0, Conservador; tudo no máximo = 100, Arrojado", () => {
    assert.deepEqual([computeSuitability(all(0)).score, computeSuitability(all(0)).profile], [0, "Conservador"]);
    assert.deepEqual([computeSuitability(all(3)).score, computeSuitability(all(3)).profile], [100, "Arrojado"]);
  });
  it("meio a meio = Moderado, com objetivo e horizonte das respostas", () => {
    const r = computeSuitability({ ...all(1), objetivo: 2, horizonte: 3, queda: 2 });
    // soma 1×5 + 2 + 3 + 2 = 12 de 24 → 50
    assert.equal(r.score, 50);
    assert.equal(r.profile, "Moderado");
    assert.equal(r.objective, "Crescer o patrimônio de forma equilibrada");
    assert.equal(r.horizon, "Longo prazo");
  });
  it("faixas", () => {
    assert.equal(profileFor(34), "Conservador");
    assert.equal(profileFor(35), "Moderado");
    assert.equal(profileFor(64), "Moderado");
    assert.equal(profileFor(65), "Arrojado");
  });
  it("recusa questionário incompleto", () => {
    const partial = all(1);
    delete partial.renda;
    assert.deepEqual(missingAnswers(partial), ["renda"]);
    assert.throws(() => computeSuitability(partial));
    assert.deepEqual(missingAnswers({ ...all(1), queda: 7 }), ["queda"]);
  });
  it("validade em meses respeita o fim do mês", () => {
    assert.equal(validUntil("2026-11-29", 24), "2028-11-29");
    assert.equal(validUntil("2026-01-31", 1), "2026-02-28");
  });
});
