import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { bestEffort, expectRows, NOTHING_CHANGED_MESSAGE } from "../expect-rows.ts";
import { actionErrorMessage } from "../../utils/action-error.ts";

function builder(result: { data: unknown; error: { code: string; message: string } | null }) {
  const calls: string[] = [];
  return {
    calls,
    select(columns: string) {
      calls.push(columns);
      return Promise.resolve(result) as never;
    },
  };
}

describe("expectRows — gravação barrada em silêncio vira erro", () => {
  it("zero linhas afetadas (RLS ou registro inexistente) vira erro legível", async () => {
    const { error, count } = await expectRows(builder({ data: [], error: null }));
    assert.equal(count, 0);
    assert.equal(error?.message, NOTHING_CHANGED_MESSAGE);
  });

  it("linha afetada passa sem erro e pede só o id de volta", async () => {
    const b = builder({ data: [{ id: "a" }], error: null });
    const { error, count } = await expectRows(b);
    assert.equal(error, null);
    assert.equal(count, 1);
    assert.deepEqual(b.calls, ["id"]);
  });

  it("erro do banco é repassado como está", async () => {
    const dbError = { code: "23505", message: "duplicado" };
    const { error } = await expectRows(builder({ data: null, error: dbError }));
    assert.equal(error, dbError);
  });

  it("mensagem própria substitui a padrão", async () => {
    const { error } = await expectRows(builder({ data: [], error: null }), "Lance salvo, mas…");
    assert.equal(error?.message, "Lance salvo, mas…");
  });
});

describe("bestEffort — gravação secundária nunca some sem rastro", () => {
  it("devolve false e registra no log quando falha", async () => {
    const original = console.error;
    const logged: unknown[][] = [];
    console.error = (...args: unknown[]) => void logged.push(args);
    try {
      const ok = await bestEffort(Promise.resolve({ error: { code: "42501", message: "rls" } as never }), "auditoria");
      assert.equal(ok, false);
      assert.equal(logged.length, 1);
    } finally {
      console.error = original;
    }
  });

  it("devolve true quando grava", async () => {
    assert.equal(await bestEffort(Promise.resolve({ error: null }), "auditoria"), true);
  });
});

describe("actionErrorMessage — nunca mostra o aviso genérico em inglês", () => {
  it("erro mascarado pelo Next em produção usa o texto da tela", () => {
    const masked = Object.assign(
      new Error("An error occurred in the Server Components render. The specific message is omitted in production builds"),
      { digest: "123" },
    );
    assert.equal(actionErrorMessage(masked, "Não foi possível salvar."), "Não foi possível salvar.");
  });

  it("falha de rede usa o texto da tela", () => {
    assert.equal(actionErrorMessage(new TypeError("Failed to fetch"), "Sem conexão."), "Sem conexão.");
  });

  it("mensagem real (ambiente local) é mantida", () => {
    assert.equal(actionErrorMessage(new Error("Informe o nome."), "x"), "Informe o nome.");
  });

  it("valor que não é erro usa o texto da tela", () => {
    assert.equal(actionErrorMessage("boom", "Falhou."), "Falhou.");
  });
});
