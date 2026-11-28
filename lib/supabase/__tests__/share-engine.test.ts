import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildChannelLink,
  maskDocument,
  maskSensitiveText,
  normalizePhoneBR,
  renderShareText,
  shareSubject,
  TEXT_TABLE_ROW_LIMIT,
  TRUNCATED_NOTE,
  type ShareContent,
} from "../../share/engine.ts";

const content: ShareContent = {
  module: "clientes",
  recordType: "cliente",
  recordId: "00000000-0000-4000-8000-000000000001",
  recordLabel: "Ana Ribeiro",
  title: "Ana Ribeiro — posição patrimonial",
  subtitle: "Assessor responsável: Carlos",
  highlights: [
    { label: "Patrimônio total", value: "R$ 1.250.000,00" },
    { label: "Consórcios ativos", value: "2" },
  ],
  sections: [
    { title: "Dados", lines: [{ label: "CPF", value: "123.456.789-09" }] },
    {
      title: "Contas",
      table: {
        columns: ["Conta", "Instituição", "Saldo"],
        rows: Array.from({ length: 15 }, (_, i) => [`Conta ${i + 1}`, "Banco X", "R$ 10,00"]),
      },
    },
    { title: "Vazia" },
  ],
  generatedAt: "2026-11-28T15:30:00.000Z",
  path: "/clientes/1",
};

describe("Compartilhar — máscaras", () => {
  it("mascara CPF e CNPJ, com ou sem pontuação", () => {
    assert.equal(maskDocument("12345678909"), "123.***.***-09");
    assert.equal(maskDocument("123.456.789-09"), "123.***.***-09");
    assert.equal(maskDocument("12.345.678/0001-90"), "12.***.***/****-90");
    assert.equal(maskDocument("987654321"), "•••• 4321");
    assert.equal(maskDocument(null), "—");
  });

  it("rede de segurança mascara documento solto no texto, sem tocar em valores e datas", () => {
    const out = maskSensitiveText("CPF 123.456.789-09, CNPJ 12345678000190, valor R$ 1.234.567,89 em 28/11/2026");
    assert.ok(out.includes("123.***.***-09"));
    assert.ok(out.includes("12.***.***/****-90"));
    assert.ok(out.includes("R$ 1.234.567,89"));
    assert.ok(out.includes("28/11/2026"));
  });
});

describe("Compartilhar — texto", () => {
  it("resumido leva só os destaques", () => {
    const text = renderShareText(content, "resumido", "whatsapp", { recipientName: "Ana Ribeiro" });
    assert.ok(text.startsWith("Olá, Ana!"));
    assert.ok(text.includes("*R$ 1.250.000,00*"));
    assert.ok(!text.includes("CONTAS"));
  });

  it("detalhado leva as seções, corta tabela longa e pula seção vazia", () => {
    const text = renderShareText(content, "detalhado", "gmail");
    assert.ok(text.includes("CONTAS"));
    assert.ok(text.includes(`Conta ${TEXT_TABLE_ROW_LIMIT}`));
    assert.ok(!text.includes(`Conta ${TEXT_TABLE_ROW_LIMIT + 1} `));
    assert.ok(text.includes("e mais 3 itens (veja o PDF)"));
    assert.ok(!text.includes("VAZIA"));
    assert.ok(!text.includes("*Conta") && !text.includes("*CONTAS*"), "e-mail não usa negrito do WhatsApp");
  });

  it("CPF nunca sai aberto, mesmo se o builder esquecer de mascarar", () => {
    const text = renderShareText(content, "detalhado", "telegram");
    assert.ok(!text.includes("456.789"));
    assert.ok(text.includes("123.***.***-09"));
  });

  it("data na hora de Brasília e assinatura de quem enviou", () => {
    const text = renderShareText(content, "resumido", "outlook", { senderName: "Maria Souza" });
    assert.ok(text.includes("28/11/2026"));
    assert.ok(text.includes("12:30"));
    assert.ok(text.includes("Enviado por Maria Souza · Primo Invest"));
  });

  it("assunto do e-mail inclui o formato", () => {
    assert.equal(shareSubject(content, "detalhado"), "Ana Ribeiro — posição patrimonial — detalhado · Primo Invest");
  });
});

describe("Compartilhar — links", () => {
  it("telefone brasileiro vira 55 + DDD + número", () => {
    assert.equal(normalizePhoneBR("(11) 98765-4321"), "5511987654321");
    assert.equal(normalizePhoneBR("+55 11 3333-4444"), "551133334444");
    assert.equal(normalizePhoneBR("123"), null);
  });

  it("WhatsApp com e sem número", () => {
    const withPhone = buildChannelLink("whatsapp", { text: "oi", subject: "s", phone: "11987654321" });
    assert.equal(withPhone.url, "https://wa.me/5511987654321?text=oi");
    const without = buildChannelLink("whatsapp", { text: "oi", subject: "s" });
    assert.equal(without.url, "https://wa.me/?text=oi");
  });

  it("Gmail e Outlook corporativo preenchem destinatário, assunto e texto; e-mail inválido fica em branco", () => {
    const gmail = buildChannelLink("gmail", { text: "corpo", subject: "Assunto", email: "ana@exemplo.com.br" });
    assert.ok(gmail.url.startsWith("https://mail.google.com/mail/?view=cm&fs=1&to=ana%40exemplo.com.br&su=Assunto&body=corpo"));
    const outlook = buildChannelLink("outlook", { text: "corpo", subject: "Assunto", email: "inválido" });
    assert.ok(outlook.url.startsWith("https://outlook.office.com/mail/deeplink/compose?to=&subject=Assunto"));
  });

  it("Telegram leva o endereço do sistema (que exige login)", () => {
    const tg = buildChannelLink("telegram", { text: "oi", subject: "s", path: "/clientes/1" });
    assert.ok(tg.url.includes(encodeURIComponent("https://www.primoinvest.com.br/clientes/1")));
  });

  it("texto longo é encurtado por linhas inteiras dentro do limite, com aviso", () => {
    const long = Array.from({ length: 600 }, (_, i) => `Linha ${i} com algum conteúdo`).join("\n");
    const link = buildChannelLink("telegram", { text: long, subject: "s" });
    assert.equal(link.truncated, true);
    assert.ok(link.url.length <= 3800);
    assert.ok(link.text.endsWith(TRUNCATED_NOTE));
    assert.ok(link.text.startsWith("Linha 0 com algum conteúdo"));
    const short = buildChannelLink("gmail", { text: "curto", subject: "s" });
    assert.equal(short.truncated, false);
  });
});
