"use client";

import { ArrowRight, CheckCircle2, Plus, XCircle } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { advanceTransfer, closeTransfer, confirmTransfer, requestTransfer } from "@/lib/actions/credit-letters";
import type { CreditLetterTransfer } from "@/lib/data/credit-letters";
import { reportActionError } from "@/lib/utils/action-error";
import { OPEN_TRANSFER_STATUSES, TRANSFER_STATUS_FLOW_LABEL } from "@/lib/utils/credit-letter-documents";
import { formatDate, formatDateTime } from "@/lib/utils/format";

const NONE = "__nenhum__";
const EXTERNAL = "__externo__";
const BTN =
  "inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary disabled:opacity-50";

type LetterOption = { id: string; label: string; clientId: string | null; clientName: string | null; transferPending: boolean };

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{children}</label>;
}

function NewTransferForm({
  letters,
  clients,
  initialLetterId,
}: {
  letters: LetterOption[];
  clients: { id: string; fullName: string }[];
  initialLetterId: string | null;
}) {
  const router = useRouter();
  const [letterId, setLetterId] = useState(initialLetterId ?? NONE);
  const letter = letters.find((l) => l.id === letterId) ?? null;
  const [from, setFrom] = useState<string>(letter?.clientId ?? EXTERNAL);
  const [fromName, setFromName] = useState("");
  const [to, setTo] = useState(NONE);
  const [reason, setReason] = useState("");
  const [protocol, setProtocol] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function chooseLetter(id: string) {
    setLetterId(id);
    const l = letters.find((x) => x.id === id);
    setFrom(l?.clientId ?? EXTERNAL);
  }

  async function submit() {
    setError(null);
    if (!letter) return setError("Escolha a carta.");
    if (letter.transferPending) return setError("Esta carta já tem uma transferência em andamento.");
    setBusy(true);
    try {
      const r = await requestTransfer({
        contractId: letter.id,
        fromClientId: from === EXTERNAL ? null : from,
        fromHolderName: from === EXTERNAL ? fromName : "",
        toClientId: to === NONE ? "" : to,
        reason,
        administratorProtocol: protocol,
      });
      if (!r.ok) return setError(r.error);
      setTo(NONE);
      setReason("");
      setProtocol("");
      setFromName("");
      router.refresh();
    } catch (e) {
      reportActionError(e, "Não foi possível solicitar a transferência.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card-premium rounded-2xl p-5">
      <h2 className="mb-3 flex items-center gap-2 text-h2 font-bold text-foreground"><Plus className="h-5 w-5 text-accent" /> Nova transferência</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
        <div className="space-y-1">
          <Label htmlFor="tr-carta">Carta *</Label>
          <Select value={letterId} onValueChange={(v) => chooseLetter(v ?? NONE)}>
            <SelectTrigger id="tr-carta" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Escolha a carta</SelectItem>
              {letters.map((l) => <SelectItem key={l.id} value={l.id}>{l.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="tr-de">Titular atual *</Label>
          <Select value={from} onValueChange={(v) => setFrom(v ?? EXTERNAL)}>
            <SelectTrigger id="tr-de" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={EXTERNAL}>Pessoa fora da carteira (ex.: vendedor da cota)</SelectItem>
              {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.fullName}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {from === EXTERNAL ? (
          <div className="space-y-1">
            <Label htmlFor="tr-de-nome">Nome do titular atual *</Label>
            <Input id="tr-de-nome" value={fromName} onChange={(e) => setFromName(e.target.value)} />
          </div>
        ) : null}
        <div className="space-y-1">
          <Label htmlFor="tr-para">Novo titular *</Label>
          <Select value={to} onValueChange={(v) => setTo(v ?? NONE)}>
            <SelectTrigger id="tr-para" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Escolha o cliente</SelectItem>
              {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.fullName}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="tr-motivo">Motivo</Label>
          <Input id="tr-motivo" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: compra de cota contemplada" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="tr-protocolo">Protocolo na administradora</Label>
          <Input id="tr-protocolo" value={protocol} onChange={(e) => setProtocol(e.target.value)} />
        </div>
      </div>
      {letter?.transferPending ? <p className="mt-2 text-xs text-destructive">Esta carta já tem uma transferência em andamento.</p> : null}
      {error ? <p className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground" role="alert">{error}</p> : null}
      <div className="mt-3 flex justify-end">
        <Button type="button" onClick={submit} disabled={busy} className="gap-1.5">{busy ? "Solicitando..." : "Solicitar transferência"}</Button>
      </div>
      <p className="mt-2 text-[11px] text-card-beige-muted-foreground">
        O titular só muda quando a transferência for <strong>confirmada com o documento de aprovação da administradora</strong>. O titular anterior fica guardado no histórico.
      </p>
    </section>
  );
}

function TransferCard({
  t,
  approvalDocs,
  canEdit,
  index,
}: {
  t: CreditLetterTransfer;
  approvalDocs: { id: string; name: string }[];
  canEdit: boolean;
  index: number;
}) {
  const router = useRouter();
  const open = OPEN_TRANSFER_STATUSES.has(t.status);
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState(NONE);
  const [notes, setNotes] = useState("");
  const [protocol, setProtocol] = useState(t.administratorProtocol ?? "");

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    try {
      const r = await fn();
      if (!r.ok) reportActionError(new Error(r.error), r.error ?? "Não foi possível atualizar a transferência.");
      else router.refresh();
    } catch (e) {
      reportActionError(e, "Não foi possível atualizar a transferência.");
    } finally {
      setBusy(false);
    }
  }

  const statusClass =
    t.status === "CONFIRMED" ? "border-success/35 bg-success/10 text-success"
    : t.status === "REJECTED" || t.status === "CANCELLED" ? "border-black/15 text-card-beige-muted-foreground"
    : "border-warning/40 bg-warning/10 text-foreground";

  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.03 }}
      className="card-premium rounded-2xl p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">
            {t.fromClientName ?? t.fromHolderName ?? "—"} <ArrowRight className="h-4 w-4 text-card-beige-muted-foreground" /> {t.toClientName ?? "—"}
          </p>
          <p className="text-xs text-card-beige-muted-foreground">
            <Link href={`/cartas-de-credito/carteira/${t.contractId}`} className="hover:underline">{t.letterLabel}</Link> · solicitada em {formatDateTime(t.requestedAt)}
            {t.administratorProtocol ? ` · protocolo ${t.administratorProtocol}` : ""}
          </p>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusClass}`}>{TRANSFER_STATUS_FLOW_LABEL[t.status] ?? t.status}</span>
      </div>
      {t.reason ? <p className="mt-2 text-xs text-foreground">Motivo: {t.reason}</p> : null}
      {t.decisionNotes ? <p className="mt-1 text-xs text-card-beige-muted-foreground">Decisão: {t.decisionNotes}</p> : null}
      {t.confirmedAt ? <p className="mt-1 text-xs text-success">Confirmada em {formatDate(t.confirmedAt)}, com documento de aprovação.</p> : null}

      {open && canEdit ? (
        <div className="mt-4 space-y-3 border-t border-black/10 pt-4">
          <div className="flex flex-wrap items-end gap-2">
            <Input value={protocol} onChange={(e) => setProtocol(e.target.value)} placeholder="Protocolo na administradora" className="w-full sm:w-[220px]" />
            {t.status !== "DOCUMENTS_PENDING" ? (
              <button type="button" disabled={busy} onClick={() => run(() => advanceTransfer(t.id, t.contractId, "DOCUMENTS_PENDING", protocol))} className={BTN}>
                Documentação pendente
              </button>
            ) : null}
            {t.status !== "AWAITING_ADMINISTRATOR" ? (
              <button type="button" disabled={busy} onClick={() => run(() => advanceTransfer(t.id, t.contractId, "AWAITING_ADMINISTRATOR", protocol))} className={BTN}>
                Enviada · aguardando administradora
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 space-y-1 sm:min-w-[240px]">
              <Label htmlFor={`tr-doc-${t.id}`}>Documento de aprovação da administradora</Label>
              <Select value={doc} onValueChange={(v) => setDoc(v ?? NONE)}>
                <SelectTrigger id={`tr-doc-${t.id}`} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{approvalDocs.length ? "Escolha o documento" : "Envie a aprovação em Documentos"}</SelectItem>
                  {approvalDocs.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observação (obrigatória para recusar ou cancelar)" className="min-w-0 flex-1 sm:min-w-[240px]" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={busy || doc === NONE} onClick={() => run(() => confirmTransfer(t.id, t.contractId, doc, notes))} className="gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> Confirmar transferência
            </Button>
            <button type="button" disabled={busy} onClick={() => run(() => closeTransfer(t.id, t.contractId, "REJECTED", notes))} className={BTN}>
              <XCircle className="h-3.5 w-3.5" /> Recusada pela administradora
            </button>
            <button type="button" disabled={busy} onClick={() => run(() => closeTransfer(t.id, t.contractId, "CANCELLED", notes))} className={BTN}>
              Cancelar
            </button>
            <Link href={`/cartas-de-credito/documentos?carta=${t.contractId}`} className={BTN}>Enviar documentos</Link>
          </div>
        </div>
      ) : null}
    </motion.li>
  );
}

export function TransfersView({
  transfers,
  letters,
  clients,
  approvalDocs,
  canEdit,
  initialLetterId,
}: {
  transfers: CreditLetterTransfer[];
  letters: LetterOption[];
  clients: { id: string; fullName: string }[];
  approvalDocs: Record<string, { id: string; name: string }[]>;
  canEdit: boolean;
  initialLetterId: string | null;
}) {
  const open = transfers.filter((t) => OPEN_TRANSFER_STATUSES.has(t.status));
  const closed = transfers.filter((t) => !OPEN_TRANSFER_STATUSES.has(t.status));
  return (
    <div className="space-y-5">
      {canEdit ? <NewTransferForm letters={letters} clients={clients} initialLetterId={initialLetterId} /> : null}
      <section className="space-y-3">
        <h2 className="text-h2 font-bold text-foreground">Em andamento ({open.length})</h2>
        {open.length === 0 ? (
          <p className="text-sm text-card-beige-muted-foreground">Nenhuma transferência em andamento.</p>
        ) : (
          <ul className="space-y-3">
            {open.map((t, i) => <TransferCard key={t.id} t={t} approvalDocs={approvalDocs[t.contractId] ?? []} canEdit={canEdit} index={i} />)}
          </ul>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-h2 font-bold text-foreground">Histórico ({closed.length})</h2>
        {closed.length === 0 ? (
          <p className="text-sm text-card-beige-muted-foreground">Nenhuma transferência encerrada.</p>
        ) : (
          <ul className="space-y-3">
            {closed.map((t, i) => <TransferCard key={t.id} t={t} approvalDocs={[]} canEdit={false} index={i} />)}
          </ul>
        )}
      </section>
    </div>
  );
}
