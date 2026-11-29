"use client";

import {
  ArrowLeftRight,
  CheckCircle2,
  FileText,
  Handshake,
  MessageSquare,
  NotebookPen,
  PenLine,
  Receipt,
  Send,
  Sparkles,
  Trophy,
  UserPlus,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";

import type { ClientTimelineEvent } from "@/lib/data/clients";
import { SHARE_CHANNEL_LABEL, SHARE_MODE_LABEL, type ShareChannel, type ShareMode } from "@/lib/share/engine";
import { EVENT_TYPE_LABEL } from "@/lib/utils/consortium-helpers";
import {
  CONTEMPLATION_METHOD_LABEL,
  OPERATION_TYPE_LABEL,
  TRANSFER_STATUS_LABEL,
} from "@/lib/utils/credit-letter-labels";
import { REQUEST_STATUS_LABEL } from "@/lib/utils/document-center-helpers";
import { categoryLabel } from "@/lib/utils/document-helpers";
import { formatCurrencyBRL, formatDateTime } from "@/lib/utils/format";

const INTERACTION_LABEL: Record<string, string> = { call: "Ligação", email: "E-mail", meeting: "Reunião" };

type Group = "todos" | "relacionamento" | "comercial" | "cartas" | "documentos" | "pagamentos" | "compartilhamentos";

const GROUP_LABEL: Record<Group, string> = {
  todos: "Tudo",
  relacionamento: "Relacionamento",
  comercial: "Comercial",
  cartas: "Cartas de Crédito",
  documentos: "Documentos",
  pagamentos: "Pagamentos",
  compartilhamentos: "Compartilhamentos",
};

const KIND_GROUP: Record<string, Exclude<Group, "todos">> = {
  cadastro: "relacionamento",
  contato: "relacionamento",
  nota: "relacionamento",
  tarefa: "relacionamento",
  oportunidade: "comercial",
  carta: "cartas",
  carta_evento: "cartas",
  correcao: "cartas",
  transferencia: "cartas",
  contemplacao: "cartas",
  documento: "documentos",
  pagamento: "pagamentos",
  compartilhamento: "compartilhamentos",
};

const KIND_ICON: Record<string, LucideIcon> = {
  cadastro: UserPlus,
  contato: MessageSquare,
  nota: NotebookPen,
  tarefa: CheckCircle2,
  oportunidade: Handshake,
  carta: WalletCards,
  carta_evento: Sparkles,
  correcao: PenLine,
  transferencia: ArrowLeftRight,
  contemplacao: Trophy,
  documento: FileText,
  pagamento: Receipt,
  compartilhamento: Send,
};

/** Texto em português de cada acontecimento (a função do banco devolve códigos). */
function describe(e: ClientTimelineEvent): { title: string; detail: string | null } {
  const t = e.title ?? "";
  switch (e.kind) {
    case "cadastro":
      return { title: "Cliente cadastrado na Primo Invest", detail: null };
    case "contato":
      return { title: `${INTERACTION_LABEL[e.subtype ?? ""] ?? "Contato"}${t ? ` — ${t}` : ""}`, detail: e.detail };
    case "nota":
      return { title: `Nota interna: ${t}`, detail: e.detail };
    case "tarefa":
      return { title: `${e.subtype === "concluida" ? "Tarefa concluída" : "Tarefa criada"}: ${t}`, detail: e.detail };
    case "oportunidade": {
      const head = e.subtype === "won" ? "Oportunidade ganha" : e.subtype === "lost" ? "Oportunidade perdida" : "Oportunidade aberta";
      const value = e.amount ? ` · ${formatCurrencyBRL(e.amount)}` : "";
      return { title: `${head}: ${t}${value}`, detail: e.subtype === "lost" && e.detail ? `Motivo: ${e.detail}` : e.detail };
    }
    case "carta":
      return {
        title: `Operação de carta registrada: ${t}`,
        detail: [e.detail ? OPERATION_TYPE_LABEL[e.detail] ?? e.detail : null, e.amount ? `Crédito ${formatCurrencyBRL(e.amount)}` : null]
          .filter(Boolean)
          .join(" · ") || null,
      };
    case "carta_evento":
      return { title: `${EVENT_TYPE_LABEL[e.subtype ?? ""] ?? "Evento da carta"} · ${t}`, detail: e.detail };
    case "correcao":
      return { title: `Correção com motivo · ${t}`, detail: e.detail ? `Motivo: ${e.detail}` : null };
    case "transferencia":
      return {
        title: `Transferência de cota ${t === "recebida" ? "recebida" : "cedida"}`,
        detail: [TRANSFER_STATUS_LABEL[e.subtype ?? ""] ?? e.subtype, e.detail].filter(Boolean).join(" · ") || null,
      };
    case "contemplacao":
      return {
        title: `Contemplação documentada · ${t}`,
        detail: [e.detail ? CONTEMPLATION_METHOD_LABEL[e.detail] ?? e.detail : null, e.amount ? formatCurrencyBRL(e.amount) : null].filter(Boolean).join(" · ") || null,
      };
    case "documento":
      return e.subtype === "solicitado"
        ? { title: `Documento solicitado: ${t}`, detail: e.detail ? REQUEST_STATUS_LABEL[e.detail] ?? e.detail : null }
        : { title: `Documento enviado: ${t}`, detail: e.detail ? categoryLabel(e.detail) : null };
    case "pagamento":
      return { title: `Pagamento conciliado${e.amount ? ` · ${formatCurrencyBRL(e.amount)}` : ""}`, detail: e.detail ? `Conciliação ${e.detail}` : null };
    case "compartilhamento":
      return {
        title: `Enviado por ${SHARE_CHANNEL_LABEL[e.subtype as ShareChannel] ?? e.subtype}`,
        detail: [e.detail ? SHARE_MODE_LABEL[e.detail as ShareMode] ?? e.detail : null, t || null].filter(Boolean).join(" · ") || null,
      };
    default:
      return { title: t || e.kind, detail: e.detail };
  }
}

function monthLabel(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date(iso));
}

/**
 * Linha do tempo única do cliente (Etapa 3b): tudo o que aconteceu com ele
 * na Primo Invest, de todos os módulos, do mais recente ao mais antigo.
 * Só leitura — criar e editar contatos, notas e tarefas continua na aba
 * Relacionamento.
 */
export function TimelineTab({ events }: { events: ClientTimelineEvent[] }) {
  const [group, setGroup] = useState<Group>("todos");

  const counts = useMemo(() => {
    const map: Record<string, number> = { todos: events.length };
    for (const e of events) {
      const g = KIND_GROUP[e.kind];
      if (g) map[g] = (map[g] ?? 0) + 1;
    }
    return map;
  }, [events]);

  const visible = group === "todos" ? events : events.filter((e) => KIND_GROUP[e.kind] === group);

  const byMonth = useMemo(() => {
    const out: { month: string; items: ClientTimelineEvent[] }[] = [];
    for (const e of visible) {
      const m = monthLabel(e.occurredAt);
      const last = out[out.length - 1];
      if (last && last.month === m) last.items.push(e);
      else out.push({ month: m, items: [e] });
    }
    return out;
  }, [visible]);

  return (
    <div className="card-premium rounded-2xl p-5 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-h2 font-bold text-foreground">Linha do tempo</h3>
          <p className="mt-1 max-w-2xl text-body-sm text-card-beige-muted-foreground">
            Tudo o que aconteceu com este cliente na Primo Invest, de todos os módulos. Clique num item para abrir a
            origem. Para registrar contato, nota ou tarefa, use a aba Relacionamento.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar a linha do tempo">
        {(Object.keys(GROUP_LABEL) as Group[]).map((g) => {
          const n = counts[g] ?? 0;
          if (g !== "todos" && n === 0) return null;
          return (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
              className={[
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150",
                group === g ? "border-primary bg-primary/15 text-foreground" : "border-border text-card-beige-muted-foreground hover:border-primary/50",
              ].join(" ")}
            >
              {GROUP_LABEL[g]} <span className="tabular-nums opacity-70">{n}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <p className="mt-6 text-body-sm text-card-beige-muted-foreground">Nada registrado ainda.</p>
      ) : (
        <div className="mt-5 space-y-6">
          {byMonth.map((m) => (
            <section key={m.month}>
              <p className="mb-2 text-label font-bold uppercase text-card-beige-muted-foreground">{m.month}</p>
              <ol className="relative space-y-2 border-l border-border pl-5">
                {m.items.map((e, i) => {
                  const Icon = KIND_ICON[e.kind] ?? Sparkles;
                  const { title, detail } = describe(e);
                  const body = (
                    <>
                      <span className="absolute -left-[29px] top-3 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card">
                        <Icon className="h-3 w-3 text-primary" />
                      </span>
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <span className="min-w-0 text-sm font-semibold text-foreground">{title}</span>
                        <span className="shrink-0 text-xs tabular-nums text-card-beige-muted-foreground">{formatDateTime(e.occurredAt)}</span>
                      </span>
                      {detail ? <span className="mt-0.5 block text-xs text-card-beige-muted-foreground">{detail}</span> : null}
                      {e.actorName ? <span className="mt-0.5 block text-[11px] text-card-beige-muted-foreground/80">por {e.actorName}</span> : null}
                    </>
                  );
                  return (
                    <motion.li
                      key={`${e.kind}-${e.subtype}-${e.occurredAt}-${i}`}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.25, delay: Math.min(i * 0.02, 0.25) }}
                      className="relative"
                    >
                      {e.href ? (
                        <Link
                          href={e.href}
                          className="block rounded-xl border border-black/10 bg-black/5 px-3.5 py-2.5 transition-all duration-200 hover:translate-x-0.5 hover:border-primary/40 hover:bg-black/10"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="rounded-xl border border-black/10 bg-black/5 px-3.5 py-2.5">{body}</div>
                      )}
                    </motion.li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
