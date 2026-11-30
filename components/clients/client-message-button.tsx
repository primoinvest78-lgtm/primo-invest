"use client";

import { Mail, MessageCircle, MessageSquareText } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { registerShare } from "@/lib/actions/share";
import { buildChannelLink, normalizePhoneBR, isValidEmail, type MessageChannel } from "@/lib/share/engine";
import { reportActionError } from "@/lib/utils/action-error";
import { availableTemplates, MESSAGE_TEMPLATE_LABEL, renderTemplate, type MessageContext, type MessageTemplateId } from "@/lib/utils/message-templates";

/**
 * Mensagens prontas para o cliente (Etapa 6b). Escolhe o modelo, confere o
 * texto e abre o WhatsApp ou o e-mail já escrito — o envio é feito pela
 * pessoa, no canal. Fica registrado na linha do tempo do cliente.
 */
export function ClientMessageButton({
  clientId,
  ctx,
  phone,
  email,
}: {
  clientId: string;
  ctx: MessageContext;
  phone: string | null;
  email: string | null;
}) {
  const templates = availableTemplates(ctx);
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState<MessageTemplateId>(templates[0]);
  const [text, setText] = useState(() => renderTemplate(templates[0], ctx));
  const subject = `${MESSAGE_TEMPLATE_LABEL[tpl]} — Primo Invest`;
  const hasPhone = Boolean(normalizePhoneBR(phone));
  const hasEmail = isValidEmail(email);

  const links = useMemo(() => {
    const make = (c: MessageChannel) => buildChannelLink(c, { text, subject, phone, email });
    return { whatsapp: make("whatsapp"), gmail: make("gmail"), outlook: make("outlook") };
  }, [text, subject, phone, email]);

  function choose(id: MessageTemplateId) {
    setTpl(id);
    setText(renderTemplate(id, ctx));
  }

  function register(channel: "whatsapp" | "gmail" | "outlook") {
    registerShare({
      module: "clientes",
      recordType: "mensagem",
      recordId: clientId,
      recordLabel: `Mensagem pronta: ${MESSAGE_TEMPLATE_LABEL[tpl]}`,
      channel,
      mode: "resumido",
      recipientKind: "cliente",
      recipientClientId: clientId,
      recipientName: ctx.clientName,
      messageLength: links[channel].text.length,
    }).catch((e) => reportActionError(e, "A mensagem foi aberta, mas não foi possível registrá-la na linha do tempo."));
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" className="font-semibold shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
        <MessageSquareText className="h-3.5 w-3.5" /> Mensagem ao cliente
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Mensagem para {ctx.clientName}</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">Escolha o modelo, confira o texto e abra o canal. Nada é enviado sozinho: você envia no WhatsApp ou no e-mail.</p>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Modelo da mensagem">
            {templates.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={tpl === id}
                onClick={() => choose(id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-all ${tpl === id ? "border-primary bg-primary text-primary-foreground" : "border-secondary/20 bg-secondary/5 text-foreground hover:border-primary/60"}`}
              >
                {MESSAGE_TEMPLATE_LABEL[id]}
              </button>
            ))}
          </div>
          <Textarea id="mensagem-texto" value={text} onChange={(e) => setText(e.target.value)} rows={10} className="font-sans text-sm" />
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["whatsapp", "WhatsApp", MessageCircle, hasPhone],
                ["gmail", "Gmail", Mail, hasEmail],
                ["outlook", "Outlook", Mail, hasEmail],
              ] as const
            ).map(([ch, label, Icon, ok]) =>
              ok ? (
                <a
                  key={ch}
                  href={links[ch].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => register(ch)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-bold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
                >
                  <Icon className="h-4 w-4" /> {label}
                </a>
              ) : (
                <span key={ch} aria-disabled="true" className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-secondary/20 px-3.5 py-2 text-sm font-bold text-foreground/50">
                  <Icon className="h-4 w-4" /> {label}
                </span>
              ),
            )}
          </div>
          {!hasPhone || !hasEmail ? (
            <p className="text-[11px] text-card-beige-muted-foreground">
              {!hasPhone ? "Sem telefone válido no cadastro: o WhatsApp fica desligado. " : ""}
              {!hasEmail ? "Sem e-mail válido no cadastro: o e-mail fica desligado. " : ""}
              Corrija em “Editar cadastro”.
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
