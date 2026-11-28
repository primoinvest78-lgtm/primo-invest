import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { describeUserAgent } from "../../utils/user-agent.ts";

describe("Histórico de acessos — navegador legível", () => {
  it("reconhece os navegadores e sistemas mais comuns", () => {
    assert.equal(
      describeUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"),
      "Chrome no Windows",
    );
    assert.equal(
      describeUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"),
      "Edge no Windows",
    );
    assert.equal(
      describeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"),
      "Safari no iPhone",
    );
    assert.equal(
      describeUserAgent("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36"),
      "Samsung Internet no Android",
    );
    assert.equal(describeUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:131.0) Gecko/20100101 Firefox/131.0"), "Firefox no Mac");
  });

  it("vazio ou estranho não quebra", () => {
    assert.equal(describeUserAgent(null), "Não informado");
    assert.equal(describeUserAgent("   "), "Não informado");
    assert.equal(describeUserAgent("curl/8.0"), "Navegador desconhecido");
  });
});
