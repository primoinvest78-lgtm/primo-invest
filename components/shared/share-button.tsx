"use client";

import { FileDown, Inbox, Mail, MessageCircle, RotateCcw, Send, Share2 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";

import { ShareDocument } from "@/components/shared/share-document";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { registerShare } from "@/lib/actions/share";
import {
  buildChannelLink,
  renderShareText,
  shareSubject,
  SHARE_CHANNEL_LABEL,
  SHARE_MODE_LABEL,
  SHARE_MODES,
  type MessageChannel,
  type ShareChannel,
  type ShareContent,
  type ShareMode,
  type ShareRecipient,
} from "@/lib/share/engine";
import { reportActionError } from "@/lib/utils/action-error";

const MESSAGE_CHANNELS: { id: MessageChannel; icon: ComponentType<{ className?: string }>; hint: string }[] = [
  { id: "whatsapp", icon: MessageCircle, hint: "Abre o WhatsApp com a mensagem pronta" },
  { id: "telegram", icon: Send, hint: "Abre o Telegram para escolher o contato" },
  { id: "gmail", icon: Mail, hint: "Abre um e-mail novo no Gmail" },
  { id: "outlook", icon: Inbox, hint: "Abre um e-mail novo no Outlook (Microsoft 365)" },
];

const MODE_HINT: Record<ShareMode, string> = {
  resumido: "Os números principais, em poucas linhas.",
  detalhado: "Tudo o que a tela mostra, organizado por seções.",
};

type RecipientChoice = "cliente" | "outro";

/**
 * Botão verde "Compartilhar" — o mesmo em todos os módulos.
 *
 * A pessoa escolhe o formato (resumido/detalhado) e o destinatário, vê o
 * texto exato que vai sair (e pode editar), e escolhe o canal. Nada é
 * publicado: o canal abre com o texto preenchido e a pessoa decide
 * enviar. Cada envio fica registrado (lib/actions/share.ts).
 */
export function ShareButton({
  content,
  suggestedRecipient = null,
  senderName = null,
}: {
  content: ShareContent;
  suggestedRecipient?: ShareRecipient | null;
  senderName?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ShareMode>("resumido");
  const [choice, setChoice] = useState<RecipientChoice>(suggestedRecipient ? "cliente" : "outro");
  const [other, setOther] = useState({ name: "", phone: "", email: "" });
  const [editedText, setEditedText] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  const recipient: ShareRecipient | null =
    choice === "cliente" && suggestedRecipient
      ? suggestedRecipient
      : other.name.trim() || other.phone.trim() || other.email.trim()
        ? { kind: "outro", name: other.name.trim(), phone: other.phone, email: other.email }
        : null;

  const renderOptions = { recipientName: recipient?.name || null, senderName };
  const previewText = editedText ?? renderShareText(content, mode, "gmail", renderOptions);
  const subject = shareSubject(content, mode);

  const links = useMemo(() => {
    const out = {} as Record<MessageChannel, ReturnType<typeof buildChannelLink>>;
    for (const { id } of MESSAGE_CHANNELS) {
      const text = editedText ?? renderShareText(content, mode, id, renderOptions);
      out[id] = buildChannelLink(id, {
        text,
        subject,
        phone: recipient?.phone,
        email: recipient?.email,
        path: content.path,
      });
    }
    return out;
    // renderOptions é derivado de recipient/senderName, já nas dependências.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, mode, editedText, subject, recipient?.name, recipient?.phone, recipient?.email, senderName]);

  function register(channel: ShareChannel, length: number) {
    registerShare({
      module: content.module,
      recordType: content.recordType,
      recordId: content.recordId,
      recordLabel: content.recordLabel,
      channel,
      mode,
      recipientKind: recipient ? recipient.kind : "nao_informado",
      recipientClientId: recipient?.kind === "cliente" ? (recipient.clientId ?? null) : null,
      recipientName: recipient?.name || null,
      messageLength: length,
    }).catch((e) => reportActionError(e, "O envio foi aberto, mas não foi possível registrá-lo no histórico."));
  }

  function handleChannel(channel: MessageChannel) {
    const link = links[channel];
    register(channel, link.text.length);
    setNotice(
      link.truncated
        ? `O texto ficou longo demais para o ${SHARE_CHANNEL_LABEL[channel]} e foi encurtado. Para mandar tudo, gere o PDF e anexe.`
        : `${SHARE_CHANNEL_LABEL[channel]} aberto em outra aba. Confira e envie por lá.`,
    );
  }

  function handlePdf() {
    register("pdf", previewText.length);
    setNotice("Na janela de impressão, escolha “Salvar como PDF”. Depois anexe o arquivo na conversa ou no e-mail.");
    setPrinting(true);
  }

  // Impressão: o documento é montado num portal no <body>; o CSS de
  // impressão (globals.css, [data-share-printing]) esconde todo o resto.
  useEffect(() => {
    if (!printing) return;
    const root = document.documentElement;
    root.setAttribute("data-share-printing", "");
    const done = () => {
      root.removeAttribute("data-share-printing");
      setPrinting(false);
    };
    window.addEventListener("afterprint", done, { once: true });
    const timer = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", done);
      root.removeAttribute("data-share-printing");
    };
  }, [printing]);

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setNotice(null);
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          data-print-hide
        >
          <DialogTrigger
            render={
              <Button className="h-11 gap-2 rounded-xl px-5 text-[0.95rem] font-bold shadow-lg shadow-primary/30 transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary hover:shadow-xl hover:shadow-primary/40" />
            }
          >
            <Share2 className="h-4 w-4" />
            Compartilhar
          </DialogTrigger>
        </motion.div>

        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Compartilhar</DialogTitle>
            <p className="text-body-sm text-card-beige-muted-foreground">{content.title}</p>
          </DialogHeader>

          <div className="space-y-5">
            {/* Formato */}
            <fieldset>
              <legend className="mb-2 text-label font-bold uppercase text-card-beige-muted-foreground">Formato</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SHARE_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      setEditedText(null);
                    }}
                    aria-pressed={mode === m}
                    className={[
                      "rounded-xl border px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5",
                      mode === m
                        ? "border-primary bg-primary/10 shadow-sm shadow-primary/20"
                        : "border-border hover:border-primary/50",
                    ].join(" ")}
                  >
                    <span className="block text-body-sm font-bold text-foreground">{SHARE_MODE_LABEL[m]}</span>
                    <span className="block text-caption text-card-beige-muted-foreground">{MODE_HINT[m]}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Destinatário */}
            <fieldset>
              <legend className="mb-2 text-label font-bold uppercase text-card-beige-muted-foreground">Destinatário</legend>
              {suggestedRecipient ? (
                <div className="mb-2 flex flex-wrap gap-2">
                  {(["cliente", "outro"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setChoice(c);
                        setEditedText(null);
                      }}
                      aria-pressed={choice === c}
                      className={[
                        "rounded-full border px-3 py-1.5 text-body-sm font-semibold transition-colors",
                        choice === c ? "border-primary bg-primary/15 text-foreground" : "border-border text-card-beige-muted-foreground hover:border-primary/50",
                      ].join(" ")}
                    >
                      {c === "cliente" ? `Cliente: ${suggestedRecipient.name}` : "Outra pessoa"}
                    </button>
                  ))}
                </div>
              ) : null}

              {choice === "cliente" && suggestedRecipient ? (
                <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-caption text-card-beige-muted-foreground">
                  Telefone: {suggestedRecipient.phone || "não cadastrado"} · E-mail: {suggestedRecipient.email || "não cadastrado"}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Input
                    id="share-recipient-name"
                    aria-label="Nome do destinatário"
                    placeholder="Nome (opcional)"
                    value={other.name}
                    onChange={(e) => {
                      setOther((o) => ({ ...o, name: e.target.value }));
                      setEditedText(null);
                    }}
                  />
                  <Input
                    id="share-recipient-phone"
                    aria-label="Telefone com DDD"
                    placeholder="Telefone com DDD"
                    inputMode="tel"
                    value={other.phone}
                    onChange={(e) => setOther((o) => ({ ...o, phone: e.target.value }))}
                  />
                  <Input
                    id="share-recipient-email"
                    aria-label="E-mail"
                    placeholder="E-mail"
                    type="email"
                    value={other.email}
                    onChange={(e) => setOther((o) => ({ ...o, email: e.target.value }))}
                  />
                </div>
              )}
            </fieldset>

            {/* Prévia */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="share-preview" className="text-label font-bold uppercase text-card-beige-muted-foreground">
                  Texto que vai sair
                </label>
                {editedText !== null ? (
                  <Button variant="ghost" size="sm" onClick={() => setEditedText(null)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restaurar texto
                  </Button>
                ) : null}
              </div>
              <Textarea
                id="share-preview"
                value={previewText}
                onChange={(e) => setEditedText(e.target.value)}
                rows={mode === "detalhado" ? 14 : 9}
                className="font-mono text-[12px] leading-relaxed"
              />
              <p className="mt-1 text-caption text-card-beige-muted-foreground">
                Você pode editar antes de enviar. No WhatsApp os valores saem em negrito. Documentos pessoais saem mascarados.
              </p>
            </div>

            {/* Canais */}
            <div>
              <p className="mb-2 text-label font-bold uppercase text-card-beige-muted-foreground">Enviar por</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {MESSAGE_CHANNELS.map(({ id, icon: Icon, hint }) => (
                  <a
                    key={id}
                    href={links[id].url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={hint}
                    onClick={() => handleChannel(id)}
                    className="flex flex-col items-center gap-1.5 rounded-xl border border-border px-3 py-3 text-body-sm font-semibold text-foreground transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:bg-primary/10 hover:shadow-md hover:shadow-primary/20 focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <Icon className="h-5 w-5 text-primary" />
                    {SHARE_CHANNEL_LABEL[id]}
                  </a>
                ))}
                <button
                  type="button"
                  onClick={handlePdf}
                  title="Gera o documento para salvar em PDF ou imprimir"
                  className="col-span-2 flex flex-col items-center gap-1.5 rounded-xl border border-border px-3 py-3 text-body-sm font-semibold text-foreground transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:bg-primary/10 hover:shadow-md hover:shadow-primary/20 sm:col-span-1"
                >
                  <FileDown className="h-5 w-5 text-primary" />
                  PDF
                </button>
              </div>
            </div>

            {notice ? (
              <p role="status" className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-body-sm font-semibold text-foreground">
                {notice}
              </p>
            ) : null}

            <p className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-caption text-card-beige-muted-foreground">
              Nenhum link público é criado: sai só o texto acima. WhatsApp, Telegram e e-mail não aceitam anexo
              por link — para mandar o PDF, gere o arquivo e anexe. Cada envio fica registrado com o seu nome,
              o canal e o formato.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {printing
        ? createPortal(
            <div data-share-print-root>
              <ShareDocument
                content={content}
                mode={mode}
                recipientName={recipient?.name || null}
                senderName={senderName}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
