"use client";

import { Ban, KeyRound, RotateCcw, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { grantClientPortalAccess, setClientPortalStatus } from "@/lib/actions/client-portal";
import type { PortalAccessRow } from "@/lib/data/client-portal";
import { reportActionError } from "@/lib/utils/action-error";
import { formatDateTime } from "@/lib/utils/format";

const BTN =
  "inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary disabled:opacity-50";
const PRIMARY =
  "inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-card transition-transform hover:-translate-y-0.5 disabled:opacity-50";

function AccessCard({ row, canManage }: { row: PortalAccessRow; canManage: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState(row.access?.email ?? row.clientEmail ?? "");
  const [reason, setReason] = useState("");
  const [suspending, setSuspending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const a = row.access;

  async function run(fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message ?? "Feito." } : { ok: false, text: r.error });
      if (r.ok) {
        setSuspending(false);
        setReason("");
        router.refresh();
      }
    } catch (e) {
      reportActionError(e, "Não foi possível concluir a ação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="card-premium space-y-3 rounded-2xl p-5 transition-all duration-200 hover:-translate-y-0.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">{row.clientName}</p>
          <p className="text-xs text-card-beige-muted-foreground">
            {row.letters} carta(s)
            {a ? ` · ${a.email} · liberado em ${formatDateTime(a.grantedAt)}` : ""}
            {a?.lastAccessAt ? ` · último acesso ${formatDateTime(a.lastAccessAt)}` : a ? " · ainda não entrou" : ""}
          </p>
          {a?.status === "SUSPENDED" ? (
            <p className="text-xs text-destructive">Suspenso em {a.suspendedAt ? formatDateTime(a.suspendedAt) : "—"} · {a.suspensionReason}</p>
          ) : null}
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
            !a ? "border-black/15 text-card-beige-muted-foreground" : a.status === "ACTIVE" ? "border-success/40 bg-success/10 text-foreground" : "border-destructive/40 bg-destructive/10 text-foreground"
          }`}
        >
          {!a ? "Sem acesso" : a.status === "ACTIVE" ? "Acesso ativo" : "Acesso suspenso"}
        </span>
      </div>

      {canManage ? (
        <div className="flex flex-wrap items-end gap-2">
          {!a ? (
            <>
              <div className="min-w-[240px] flex-1 space-y-1">
                <label htmlFor={`e-${row.clientId}`} className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">E-mail do cliente</label>
                <Input id={`e-${row.clientId}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <button type="button" className={PRIMARY} disabled={busy || !email.trim()} onClick={() => run(() => grantClientPortalAccess(row.clientId, email))}>
                <KeyRound className="h-3.5 w-3.5" /> Liberar Área do Cliente
              </button>
            </>
          ) : a.status === "ACTIVE" ? (
            <>
              <button type="button" className={BTN} disabled={busy} onClick={() => run(() => grantClientPortalAccess(row.clientId, a.email))}>
                <Send className="h-3.5 w-3.5" /> Reenviar link de acesso
              </button>
              {suspending ? (
                <>
                  <Input className="min-w-[220px] flex-1" placeholder="Motivo da suspensão" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motivo da suspensão" />
                  <button type="button" className={BTN} disabled={busy || !reason.trim()} onClick={() => run(() => setClientPortalStatus(a.id, false, reason))}>
                    Confirmar suspensão
                  </button>
                  <button type="button" className={BTN} disabled={busy} onClick={() => setSuspending(false)}>Voltar</button>
                </>
              ) : (
                <button type="button" className={BTN} disabled={busy} onClick={() => setSuspending(true)}>
                  <Ban className="h-3.5 w-3.5" /> Suspender acesso
                </button>
              )}
            </>
          ) : (
            <button type="button" className={PRIMARY} disabled={busy} onClick={() => run(() => setClientPortalStatus(a.id, true, ""))}>
              <RotateCcw className="h-3.5 w-3.5" /> Reativar acesso
            </button>
          )}
        </div>
      ) : null}
      {msg ? <p className={`text-xs ${msg.ok ? "text-success" : "text-destructive"}`} role="status">{msg.text}</p> : null}
    </li>
  );
}

export function ClientAccessView({ rows, canManage }: { rows: PortalAccessRow[]; canManage: boolean }) {
  if (rows.length === 0) {
    return <div className="card-premium rounded-2xl p-8 text-center text-body-sm text-card-beige-muted-foreground">Nenhum cliente com carta cadastrada.</div>;
  }
  return (
    <ul className="space-y-3">
      {rows.map((r) => <AccessCard key={r.clientId} row={r} canManage={canManage} />)}
    </ul>
  );
}
