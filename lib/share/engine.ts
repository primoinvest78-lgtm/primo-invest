/**
 * Motor do botão "Compartilhar".
 *
 * Cada módulo descreve O QUE tem para mostrar (ShareContent: destaques +
 * seções). Este motor decide COMO isso sai: versão resumida ou
 * detalhada, adaptada a cada canal (WhatsApp, Telegram, Gmail, Outlook),
 * com documentos mascarados e respeitando o limite de tamanho de cada
 * canal. O PDF usa o mesmo conteúdo (components/shared/share-document).
 *
 * Arquivo puro, sem dependências — testado em
 * lib/supabase/__tests__/share-engine.test.ts.
 *
 * Privacidade: nada aqui cria link público. O link do sistema (quando
 * existe) exige login e ser membro da organização.
 */

export const SHARE_MODES = ["resumido", "detalhado"] as const;
export type ShareMode = (typeof SHARE_MODES)[number];

export const SHARE_CHANNELS = ["whatsapp", "telegram", "gmail", "outlook", "pdf"] as const;
export type ShareChannel = (typeof SHARE_CHANNELS)[number];
export type MessageChannel = Exclude<ShareChannel, "pdf">;

export const SHARE_MODULES = [
  "relatorios",
  "clientes",
  "cartas_de_credito",
  "consorcios",
  "pagamentos",
  "patrimonio",
  "painel",
  "leads",
  "oportunidades",
  "tarefas",
  "documentos",
] as const;
export type ShareModule = (typeof SHARE_MODULES)[number];

export const SHARE_MODE_LABEL: Record<ShareMode, string> = {
  resumido: "Resumido",
  detalhado: "Detalhado",
};

export const SHARE_CHANNEL_LABEL: Record<ShareChannel, string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  gmail: "Gmail",
  outlook: "Outlook",
  pdf: "PDF",
};

export type ShareLine = { label: string; value: string };

export type ShareTable = {
  columns: string[];
  rows: string[][];
};

export type ShareSection = {
  title: string;
  lines?: ShareLine[];
  table?: ShareTable;
  note?: string;
};

export type ShareContent = {
  module: ShareModule;
  /** Tipo do registro (ex.: "relatorio", "cliente") — vai para o registro de envios. */
  recordType: string;
  recordId: string | null;
  /** Nome curto do registro (ex.: nome do cliente) — vai para o registro de envios. */
  recordLabel: string;
  title: string;
  subtitle?: string | null;
  /** Os números principais — é o que vai na versão resumida. */
  highlights: ShareLine[];
  /** Tudo o que a tela mostra, organizado — vai na versão detalhada. */
  sections: ShareSection[];
  /** Data/hora ISO em que o conteúdo foi montado. */
  generatedAt: string;
  /** Caminho interno (ex.: /clientes/123). Abrir exige login. */
  path?: string | null;
};

export type ShareRecipient = {
  kind: "cliente" | "outro";
  clientId?: string | null;
  name: string;
  phone?: string | null;
  email?: string | null;
};

export const APP_BASE_URL = "https://www.primoinvest.com.br";

/** Linhas por tabela no texto detalhado; o restante fica no PDF. */
export const TEXT_TABLE_ROW_LIMIT = 12;

/**
 * Limite do LINK inteiro (já codificado) por canal. Navegadores e os
 * próprios serviços cortam ou recusam links muito longos; o Telegram
 * aceita no máximo 4.096 caracteres por mensagem.
 */
export const CHANNEL_URL_LIMIT: Record<MessageChannel, number> = {
  whatsapp: 6000,
  telegram: 3800,
  gmail: 7000,
  outlook: 7000,
};

export const TRUNCATED_NOTE = "… (texto encurtado — a versão completa está no PDF)";

/* ────────────────────────────────────────────────────────────────
 * Máscaras
 * ──────────────────────────────────────────────────────────────── */

function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** CPF → 123.***.***-45 · CNPJ → 12.***.***\/****-90 · outro → últimos 4. */
export function maskDocument(value: string | null | undefined): string {
  if (!value) return "—";
  const d = onlyDigits(value);
  if (d.length === 11) return `${d.slice(0, 3)}.***.***-${d.slice(9)}`;
  if (d.length === 14) return `${d.slice(0, 2)}.***.***/****-${d.slice(12)}`;
  if (d.length >= 5) return `•••• ${d.slice(-4)}`;
  return "•••";
}

const CPF_PATTERN = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const CNPJ_PATTERN = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;

/**
 * Rede de segurança no texto final: qualquer CPF ou CNPJ que tenha
 * escapado do builder sai mascarado. Valores em reais (com vírgula) e
 * datas não casam com os padrões.
 */
export function maskSensitiveText(text: string): string {
  return text
    .replace(CNPJ_PATTERN, (m) => maskDocument(m))
    .replace(CPF_PATTERN, (m) => maskDocument(m));
}

/* ────────────────────────────────────────────────────────────────
 * Texto
 * ──────────────────────────────────────────────────────────────── */

function bold(text: string, channel: MessageChannel): string {
  return channel === "whatsapp" ? `*${text}*` : text;
}

function heading(text: string, channel: MessageChannel): string {
  if (channel === "whatsapp") return `*${text.toUpperCase()}*`;
  if (channel === "telegram") return text.toUpperCase();
  return `${text.toUpperCase()}\n${"-".repeat(Math.min(text.length, 40))}`;
}

function formatDateTimeBR(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function linesBlock(lines: ShareLine[], channel: MessageChannel): string[] {
  return lines.map((l) => `• ${l.label}: ${bold(l.value, channel)}`);
}

function tableBlock(table: ShareTable): string[] {
  const shown = table.rows.slice(0, TEXT_TABLE_ROW_LIMIT);
  const out = shown.map((row) =>
    `• ${row
      .map((cell, i) => (i === 0 ? cell : `${table.columns[i] ?? ""}: ${cell}`.replace(/^: /, "")))
      .filter((cell) => cell.trim() !== "")
      .join(" · ")}`,
  );
  const rest = table.rows.length - shown.length;
  if (rest > 0) out.push(`• … e mais ${rest} ${rest === 1 ? "item" : "itens"} (veja o PDF)`);
  if (table.rows.length === 0) out.push("• Nenhum registro.");
  return out;
}

export type RenderOptions = {
  recipientName?: string | null;
  senderName?: string | null;
};

/** Primeiro nome, para a saudação. */
function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

export function renderShareText(
  content: ShareContent,
  mode: ShareMode,
  channel: MessageChannel,
  options: RenderOptions = {},
): string {
  const out: string[] = [];
  const greetingName = firstName(options.recipientName);
  out.push(greetingName ? `Olá, ${greetingName}!` : "Olá!");
  out.push("");
  out.push(bold(content.title, channel));
  if (content.subtitle) out.push(content.subtitle);
  out.push("");

  if (content.highlights.length > 0) {
    out.push(heading(mode === "resumido" ? "Resumo" : "Destaques", channel));
    out.push(...linesBlock(content.highlights, channel));
    out.push("");
  }

  if (mode === "detalhado") {
    for (const section of content.sections) {
      const body: string[] = [];
      if (section.lines?.length) body.push(...linesBlock(section.lines, channel));
      if (section.table) body.push(...tableBlock(section.table));
      if (section.note) body.push(section.note);
      if (body.length === 0) continue;
      out.push(heading(section.title, channel));
      out.push(...body);
      out.push("");
    }
  }

  out.push(`Posição de ${formatDateTimeBR(content.generatedAt)}.`);
  if (options.senderName?.trim()) out.push(`Enviado por ${options.senderName.trim()} · Primo Invest`);
  else out.push("Primo Invest");

  return maskSensitiveText(out.join("\n").replace(/\n{3,}/g, "\n\n").trim());
}

export function shareSubject(content: ShareContent, mode: ShareMode): string {
  return maskSensitiveText(`${content.title} — ${SHARE_MODE_LABEL[mode].toLowerCase()} · Primo Invest`);
}

/* ────────────────────────────────────────────────────────────────
 * Links dos canais
 * ──────────────────────────────────────────────────────────────── */

/** Telefone brasileiro em formato internacional só com dígitos (55 + DDD + número). */
export function normalizePhoneBR(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = onlyDigits(phone);
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (d.length < 12 || d.length > 13) return null;
  return d;
}

export function isValidEmail(email: string | null | undefined): boolean {
  return !!email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

type LinkInput = {
  text: string;
  subject: string;
  phone?: string | null;
  email?: string | null;
  path?: string | null;
};

function buildUrl(channel: MessageChannel, input: LinkInput, text: string): string {
  const enc = encodeURIComponent;
  const email = isValidEmail(input.email) ? input.email!.trim() : "";
  switch (channel) {
    case "whatsapp": {
      const phone = normalizePhoneBR(input.phone);
      return phone ? `https://wa.me/${phone}?text=${enc(text)}` : `https://wa.me/?text=${enc(text)}`;
    }
    case "telegram": {
      // O Telegram exige um endereço no compartilhamento. Vai o do
      // sistema — abri-lo pede login; não há dado público nele.
      const url = `${APP_BASE_URL}${input.path ?? ""}`;
      return `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`;
    }
    case "gmail":
      return `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(email)}&su=${enc(input.subject)}&body=${enc(text)}`;
    case "outlook":
      // Outlook corporativo (Microsoft 365).
      return `https://outlook.office.com/mail/deeplink/compose?to=${enc(email)}&subject=${enc(input.subject)}&body=${enc(text)}`;
  }
}

/**
 * Link pronto para abrir o canal com a mensagem preenchida. Se o link
 * passar do limite do canal, o texto é encurtado por linhas inteiras e
 * ganha o aviso de que a versão completa está no PDF.
 */
export function buildChannelLink(
  channel: MessageChannel,
  input: LinkInput,
): { url: string; truncated: boolean; text: string } {
  const limit = CHANNEL_URL_LIMIT[channel];
  let url = buildUrl(channel, input, input.text);
  if (url.length <= limit) return { url, truncated: false, text: input.text };

  const lines = input.text.split("\n");
  let keep = lines.length;
  let text = input.text;
  while (keep > 1) {
    keep -= 1;
    text = `${lines.slice(0, keep).join("\n").trimEnd()}\n\n${TRUNCATED_NOTE}`;
    url = buildUrl(channel, input, text);
    if (url.length <= limit) return { url, truncated: true, text };
  }
  text = TRUNCATED_NOTE;
  return { url: buildUrl(channel, input, text), truncated: true, text };
}
