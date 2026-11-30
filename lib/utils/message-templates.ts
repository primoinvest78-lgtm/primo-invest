/**
 * Mensagens prontas para o cliente (Etapa 6b) — funções puras.
 * A equipe escolhe o modelo, confere/edita o texto e abre o WhatsApp ou o
 * e-mail já escrito (um clique; nada é enviado sozinho). Cada envio fica
 * registrado na linha do tempo do cliente pelo mesmo registro do Compartilhar.
 */

export type MessageContext = {
  clientName: string;
  senderName: string | null;
  today: string;
  nextInstallment: { number: number; dueDate: string; amount: number; contractLabel: string } | null;
  documents: { name: string; expiresAt: string | null }[];
  birthDate: string | null;
};

export type MessageTemplateId = "parcela" | "documento" | "aniversario" | "contato";

export const MESSAGE_TEMPLATE_LABEL: Record<MessageTemplateId, string> = {
  parcela: "Lembrete de vencimento",
  documento: "Documento pendente",
  aniversario: "Parabéns pelo aniversário",
  contato: "Retomar o contato",
};

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] ?? full;
}

function signature(ctx: MessageContext): string {
  return ctx.senderName ? `${ctx.senderName} — Primo Invest` : "Equipe Primo Invest";
}

/** Modelos que fazem sentido para este cliente agora (ex.: sem parcela aberta, sem lembrete de vencimento). */
export function availableTemplates(ctx: MessageContext): MessageTemplateId[] {
  const out: MessageTemplateId[] = [];
  if (ctx.nextInstallment) out.push("parcela");
  if (ctx.documents.length) out.push("documento");
  if (ctx.birthDate) out.push("aniversario");
  out.push("contato");
  return out;
}

export function renderTemplate(id: MessageTemplateId, ctx: MessageContext): string {
  const name = firstName(ctx.clientName);
  if (id === "parcela" && ctx.nextInstallment) {
    const i = ctx.nextInstallment;
    return [
      `Olá, ${name}! Tudo bem?`,
      "",
      `Passando para lembrar que a parcela ${i.number} da sua carta de crédito (${i.contractLabel}) vence em ${dateBR(i.dueDate)}, no valor de ${brl(i.amount)}.`,
      "",
      "Se já pagou, pode desconsiderar. Qualquer dúvida, estou à disposição.",
      "",
      signature(ctx),
    ].join("\n");
  }
  if (id === "documento" && ctx.documents.length) {
    const list = ctx.documents.slice(0, 5).map((d) => `• ${d.name}${d.expiresAt ? ` (vence em ${dateBR(d.expiresAt)})` : ""}`);
    return [
      `Olá, ${name}! Tudo bem?`,
      "",
      ctx.documents.length === 1 ? "Precisamos da versão atualizada deste documento:" : "Precisamos da versão atualizada destes documentos:",
      ...list,
      "",
      "Pode me enviar por aqui mesmo? Obrigado!",
      "",
      signature(ctx),
    ].join("\n");
  }
  if (id === "aniversario") {
    return [`Olá, ${name}!`, "", "A equipe da Primo Invest deseja um feliz aniversário, com muita saúde e conquistas. Conte sempre conosco!", "", signature(ctx)].join("\n");
  }
  return [
    `Olá, ${name}! Tudo bem?`,
    "",
    "Faz um tempo que não conversamos. Gostaria de saber como você está e se posso ajudar em algo sobre suas cartas de crédito e seus planos.",
    "",
    "Quando for bom para você conversarmos?",
    "",
    signature(ctx),
  ].join("\n");
}
