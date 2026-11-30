"use client";

import { Check, FileText, Inbox, X } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { getSubmissionFileUrl, reviewClientSubmission } from "@/lib/actions/client-portal";
import type { StaffSubmission } from "@/lib/data/client-portal";
import { formatDate } from "@/lib/utils/format";

const LABEL: Record<StaffSubmission["status"], string> = { pending: "Aguardando conferência", accepted: "Aceito", rejected: "Recusado" };

function size(n: number | null) {
  if (!n) return "";
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function Row({ s, canReview }: { s: StaffSubmission; canReview: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function open() {
    setBusy("abrir");
    const r = await getSubmissionFileUrl(s.id);
    setBusy(null);
    if (r.ok) window.open(r.url, "_blank", "noopener,noreferrer");
    else setMsg({ ok: false, text: r.error });
  }
  async function review(accept: boolean) {
    setBusy(accept ? "aceitar" : "recusar");
    const r = await reviewClientSubmission(s.id, accept, note);
    setBusy(null);
    setMsg(r.ok ? { ok: true, text: r.message ?? "Feito." } : { ok: false, text: r.error });
    if (r.ok) {
      setRejecting(false);
      router.refresh();
    }
  }

  return (
    <li className="card-premium rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">{s.title}</p>
          <p className="text-xs text-card-beige-muted-foreground">
            {s.clientName} · {s.fileName} {s.fileSize ? `· ${size(s.fileSize)}` : ""} · enviado em {formatDate(s.createdAt)}
            {s.requestId ? " · responde a uma solicitação" : ""}
          </p>
          {s.status === "rejected" && s.reviewNote ? <p className="mt-1 text-xs text-destructive">Motivo da recusa: {s.reviewNote}</p> : null}
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            s.status === "accepted" ? "bg-success text-white" : s.status === "rejected" ? "bg-destructive text-white" : "bg-primary text-primary-foreground"
          }`}
        >
          {LABEL[s.status]}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={open}
          disabled={busy !== null}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-secondary px-3 text-xs font-bold text-secondary-foreground transition-colors hover:bg-accent disabled:opacity-60"
        >
          <FileText className="h-3.5 w-3.5" /> {busy === "abrir" ? "Abrindo…" : "Abrir arquivo"}
        </button>
        {s.status === "pending" && canReview ? (
          <>
            <button
              type="button"
              onClick={() => review(true)}
              disabled={busy !== null}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground transition-all hover:-translate-y-0.5 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" /> {busy === "aceitar" ? "Aceitando…" : "Aceitar"}
            </button>
            <button
              type="button"
              onClick={() => setRejecting((v) => !v)}
              disabled={busy !== null}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-destructive px-3 text-xs font-bold text-destructive transition-colors hover:bg-destructive hover:text-white disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" /> Recusar
            </button>
          </>
        ) : null}
      </div>

      {rejecting ? (
        <div className="mt-3 space-y-2">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Motivo que o cliente vai ler. Ex.: a foto está ilegível, envie de novo."
            className="w-full rounded-xl border border-black/15 bg-white px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={() => review(false)}
            disabled={busy !== null}
            className="inline-flex h-9 items-center rounded-xl bg-destructive px-3 text-xs font-bold text-white disabled:opacity-60"
          >
            {busy === "recusar" ? "Recusando…" : "Confirmar recusa"}
          </button>
        </div>
      ) : null}
      {msg ? (
        <p className={`mt-2 text-xs font-semibold ${msg.ok ? "text-success" : "text-destructive"}`} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </p>
      ) : null}
    </li>
  );
}

/** Conferência dos documentos enviados pelos clientes (Etapa 7b). */
export function SubmissionsReview({ items, canReview }: { items: StaffSubmission[]; canReview: boolean }) {
  const [tab, setTab] = useState<"pending" | "done">("pending");
  const pending = items.filter((i) => i.status === "pending");
  const done = items.filter((i) => i.status !== "pending");
  const list = tab === "pending" ? pending : done;

  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="space-y-3" aria-labelledby="envios-titulo">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="envios-titulo" className="font-heading text-h2 font-bold text-foreground">Documentos enviados pelos clientes</h2>
          <p className="text-xs text-card-beige-muted-foreground">
            Aceitar coloca o arquivo no Cofre, ligado ao cliente e à carta, oculto ao cliente até alguém liberar. Recusar exige um motivo, que o cliente lê.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl bg-secondary p-1">
          {(
            [
              ["pending", `Para conferir · ${pending.length}`],
              ["done", `Conferidos · ${done.length}`],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${tab === k ? "bg-primary text-primary-foreground" : "text-secondary-foreground hover:text-primary"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {!canReview ? <p className="text-xs text-card-beige-muted-foreground">Seu perfil só consulta; a conferência fica com a equipe operacional.</p> : null}
      {list.length === 0 ? (
        <div className="card-premium flex items-center gap-2 rounded-2xl p-5 text-sm text-card-beige-muted-foreground">
          <Inbox className="h-4 w-4" /> {tab === "pending" ? "Nenhum envio esperando conferência." : "Nenhum envio conferido ainda."}
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.map((s) => (
            <Row key={s.id} s={s} canReview={canReview} />
          ))}
        </ul>
      )}
    </motion.section>
  );
}
