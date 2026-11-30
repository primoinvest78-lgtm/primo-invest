"use client";

import { Calculator, CheckCircle2, FilePlus2, Loader2, Pencil, Send, XCircle } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";

import { ShareButton } from "@/components/shared/share-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveProposal, setProposalStatus } from "@/lib/actions/credit-proposals";
import type { CreditProposal } from "@/lib/data/credit-proposals";
import type { ShareContent, ShareRecipient } from "@/lib/share/engine";
import { CONSORTIUM_TYPE_OPTIONS } from "@/lib/utils/credit-letter-labels";
import { PROPOSAL_STATUS_LABEL, simulate, simulationProblems, type ProposalStatus } from "@/lib/utils/credit-proposal";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

const NONE = "none";
const ESTIMATE_NOTE = "Valores estimados para conversa. Prevalecem as condições, taxas e índices da administradora no contrato.";

const STATUS_TONE: Record<ProposalStatus, string> = {
  draft: "bg-secondary/10 text-foreground",
  sent: "bg-accent/15 text-foreground",
  accepted: "bg-success/15 text-foreground",
  rejected: "bg-destructive/12 text-foreground",
  cancelled: "bg-secondary/10 text-foreground/70",
};

function num(v: string): number {
  const s = v.trim();
  if (!s) return 0;
  return s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
}
const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "space-y-1 sm:col-span-2" : "space-y-1"}>
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

/* ── Simulador (cria ou edita um rascunho) ───────────────────────────── */
function SimulateDialog({
  opportunityId,
  administrators,
  proposal,
  defaultCredit,
}: {
  opportunityId: string;
  administrators: { id: string; name: string }[];
  proposal?: CreditProposal;
  defaultCredit: number | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [adm, setAdm] = useState(proposal?.administratorId ?? NONE);
  const [type, setType] = useState(proposal?.consortiumType ?? "Imóveis");
  const [credit, setCredit] = useState(str(proposal?.creditAmount ?? defaultCredit));
  const [term, setTerm] = useState(str(proposal?.termMonths ?? 180));
  const [fee, setFee] = useState(str(proposal?.adminFeePct ?? 15));
  const [reserve, setReserve] = useState(str(proposal?.reserveFundPct ?? 2));
  const [insurance, setInsurance] = useState(str(proposal?.insuranceMonthly ?? 0));
  const [index, setIndex] = useState(proposal?.adjustmentIndex ?? "");
  const [validUntil, setValidUntil] = useState(proposal?.validUntil ?? "");
  const [notes, setNotes] = useState(proposal?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const input = { creditAmount: num(credit), termMonths: num(term), adminFeePct: num(fee), reserveFundPct: num(reserve), insuranceMonthly: num(insurance) };
  const problems = simulationProblems(input);
  const sim = problems.length ? null : simulate(input);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (problems.length) return setError(problems[0]);
    setSaving(true);
    const r = await saveProposal({
      id: proposal?.id,
      opportunityId,
      administratorId: adm === NONE ? null : adm,
      consortiumType: type,
      ...input,
      adjustmentIndex: index,
      validUntil: validUntil || null,
      notes,
    });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      {proposal ? (
        <DialogTrigger render={<Button variant="ghost" size="sm" />}>
          <Pencil className="h-3.5 w-3.5" /> Editar
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button className="h-10 gap-2 rounded-xl px-4 font-bold shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
          <Calculator className="h-4 w-4" /> Simular carta
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{proposal ? `Editar ${proposal.number}` : "Simular carta de crédito"}</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">{ESTIMATE_NOTE}</p>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Tipo de consórcio">
              <Select value={type} onValueChange={(v) => setType(String(v ?? "Imóveis"))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{CONSORTIUM_TYPE_OPTIONS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Administradora">
              <Select value={adm} onValueChange={(v) => setAdm(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>A definir</SelectItem>
                  {administrators.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Valor do crédito (R$) *"><Input id="sim-credito" inputMode="decimal" value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="0,00" /></Field>
            <Field label="Prazo (meses) *"><Input id="sim-prazo" inputMode="numeric" value={term} onChange={(e) => setTerm(e.target.value)} /></Field>
            <Field label="Taxa de administração total (%)"><Input id="sim-taxa" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
            <Field label="Fundo de reserva total (%)"><Input id="sim-fundo" inputMode="decimal" value={reserve} onChange={(e) => setReserve(e.target.value)} /></Field>
            <Field label="Seguro mensal (R$)"><Input id="sim-seguro" inputMode="decimal" value={insurance} onChange={(e) => setInsurance(e.target.value)} /></Field>
            <Field label="Índice de reajuste"><Input id="sim-indice" value={index} onChange={(e) => setIndex(e.target.value)} maxLength={40} placeholder="Ex.: INCC, IPCA" /></Field>
            <Field label="Proposta válida até"><Input id="sim-validade" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></Field>
            <Field label="Observações" wide><Textarea id="sim-obs" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} /></Field>
          </div>

          <div className={`rounded-xl p-4 ${sim ? "block-navy-3d" : "border border-dashed border-border"}`} role="status">
            {sim ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <div className="col-span-2 sm:col-span-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">Parcela estimada</p>
                  <p className="font-heading text-[28px] font-bold tabular-nums text-secondary-foreground">{formatCurrencyBRL(sim.installment)}</p>
                </div>
                <Mini label="Fundo comum" value={formatCurrencyBRL(sim.commonFundMonthly)} />
                <Mini label="Taxa de adm." value={formatCurrencyBRL(sim.adminFeeMonthly)} />
                <Mini label="Fundo de reserva" value={formatCurrencyBRL(sim.reserveFundMonthly)} />
                <Mini label="Seguro" value={formatCurrencyBRL(sim.insuranceMonthly)} />
                <Mini label="Total a pagar" value={formatCurrencyBRL(sim.total)} />
                <Mini label="Custo além do crédito" value={`${formatCurrencyBRL(sim.extraCost)} (${sim.extraCostPct.toLocaleString("pt-BR")}%)`} />
              </div>
            ) : (
              <p className="text-xs text-card-beige-muted-foreground">{problems[0]}</p>
            )}
          </div>

          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving || !sim}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {proposal ? "Salvar rascunho" : "Salvar como proposta"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Valor dentro do quadro azul-marinho do resultado. */
function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-primary/90">{label}</p>
      <p className="font-semibold tabular-nums text-secondary-foreground">{value}</p>
    </div>
  );
}

/* ── Mudar situação (com motivo quando recusa/cancela) ───────────────── */
function StatusButton({
  proposal,
  status,
  label,
  icon,
  needsReason,
  variant = "outline",
}: {
  proposal: CreditProposal;
  status: Exclude<ProposalStatus, "draft">;
  label: string;
  icon: ReactNode;
  needsReason?: boolean;
  variant?: "outline" | "ghost" | "default";
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    const r = await setProposalStatus({ id: proposal.id, opportunityId: proposal.opportunityId, status, reason: needsReason ? reason : undefined });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setAsking(false);
    router.refresh();
  }

  if (asking) {
    return (
      <span className="flex w-full flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card p-2">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motivo (mínimo 5 caracteres)" className="h-8 min-w-0 flex-1" autoFocus />
        <Button size="sm" variant="destructive" onClick={run} disabled={busy}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {label}</Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)} disabled={busy}>Voltar</Button>
        {error ? <span className="w-full text-[11px] text-destructive">{error}</span> : null}
      </span>
    );
  }
  return (
    <>
      <Button size="sm" variant={variant} disabled={busy} onClick={() => (needsReason ? setAsking(true) : run())}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon} {label}
      </Button>
      {error ? <span className="w-full text-[11px] text-destructive">{error}</span> : null}
    </>
  );
}

function shareContentFor(p: CreditProposal, title: string, admName: string | null): ShareContent {
  return {
    module: "oportunidades",
    recordType: "proposta",
    recordId: p.id,
    recordLabel: p.number,
    title: `Proposta ${p.number} — carta de crédito`,
    subtitle: title,
    highlights: [
      { label: "Crédito", value: formatCurrencyBRL(p.creditAmount) },
      { label: "Prazo", value: `${p.termMonths} meses` },
      { label: "Parcela estimada", value: formatCurrencyBRL(p.installmentAmount) },
      { label: "Total estimado", value: formatCurrencyBRL(p.totalAmount) },
    ],
    sections: [
      {
        title: "Condições simuladas",
        lines: [
          { label: "Tipo de consórcio", value: p.consortiumType ?? "—" },
          { label: "Administradora", value: admName ?? "A definir" },
          { label: "Taxa de administração total", value: `${p.adminFeePct.toLocaleString("pt-BR")}%` },
          { label: "Fundo de reserva total", value: `${p.reserveFundPct.toLocaleString("pt-BR")}%` },
          { label: "Seguro mensal", value: formatCurrencyBRL(p.insuranceMonthly) },
          ...(p.adjustmentIndex ? [{ label: "Índice de reajuste", value: p.adjustmentIndex }] : []),
          ...(p.validUntil ? [{ label: "Válida até", value: formatDate(p.validUntil) }] : []),
        ],
        note: ESTIMATE_NOTE,
      },
    ],
    generatedAt: new Date().toISOString(),
    path: `/oportunidades/${p.opportunityId}`,
  };
}

/**
 * Propostas da oportunidade (Etapa 5a): simular → salvar rascunho →
 * enviar → aceita/recusada → criar a operação de carta.
 */
export function ProposalsSection({
  opportunityId,
  opportunityTitle,
  proposals,
  administrators,
  defaultCredit,
  canEdit,
  canCreateOperation,
  recipient,
  senderName,
}: {
  opportunityId: string;
  opportunityTitle: string;
  proposals: CreditProposal[];
  administrators: { id: string; name: string }[];
  defaultCredit: number | null;
  canEdit: boolean;
  canCreateOperation: boolean;
  recipient: ShareRecipient | null;
  senderName: string | null;
}) {
  const admName = (id: string | null) => administrators.find((a) => a.id === id)?.name ?? null;
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="card-premium rounded-2xl p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-h2 font-bold text-foreground"><Calculator className="h-5 w-5 text-primary" /> Propostas de carta de crédito</h2>
          <p className="text-xs text-card-beige-muted-foreground">Simule, envie ao cliente e, quando ele aceitar, crie a operação já preenchida.</p>
        </div>
        {canEdit ? <SimulateDialog opportunityId={opportunityId} administrators={administrators} defaultCredit={defaultCredit} /> : null}
      </div>

      {proposals.length === 0 ? (
        <p className="mt-4 text-body-sm text-card-beige-muted-foreground">Nenhuma proposta ainda. Use “Simular carta”.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {proposals.map((p, i) => (
            <motion.li
              key={p.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.04 }}
              className="rounded-xl border border-black/10 bg-black/[0.03] p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-foreground">
                    {p.number} <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_TONE[p.status]}`}>{PROPOSAL_STATUS_LABEL[p.status]}</span>
                  </p>
                  <p className="text-xs text-card-beige-muted-foreground">
                    {p.consortiumType ?? "Consórcio"} · {admName(p.administratorId) ?? "administradora a definir"} · criada em {formatDate(p.createdAt)}
                    {p.validUntil ? ` · válida até ${formatDate(p.validUntil)}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Parcela estimada</p>
                  <p className="text-lg font-bold tabular-nums text-foreground">{formatCurrencyBRL(p.installmentAmount)}</p>
                </div>
              </div>
              <p className="mt-2 text-sm text-foreground">
                Crédito <b>{formatCurrencyBRL(p.creditAmount)}</b> em <b>{p.termMonths} meses</b> · taxa {p.adminFeePct.toLocaleString("pt-BR")}% · fundo {p.reserveFundPct.toLocaleString("pt-BR")}% · total {formatCurrencyBRL(p.totalAmount)}
              </p>
              {p.decisionReason ? <p className="mt-1 text-xs text-card-beige-muted-foreground">Motivo: {p.decisionReason}</p> : null}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
                <ShareButton content={shareContentFor(p, opportunityTitle, admName(p.administratorId))} suggestedRecipient={recipient} senderName={senderName} />
                {canEdit && p.status === "draft" ? (
                  <>
                    <SimulateDialog opportunityId={opportunityId} administrators={administrators} proposal={p} defaultCredit={null} />
                    <StatusButton proposal={p} status="sent" label="Marcar como enviada" icon={<Send className="h-3.5 w-3.5" />} />
                    <StatusButton proposal={p} status="cancelled" label="Cancelar" icon={<XCircle className="h-3.5 w-3.5" />} needsReason variant="ghost" />
                  </>
                ) : null}
                {canEdit && p.status === "sent" ? (
                  <>
                    <StatusButton proposal={p} status="accepted" label="Cliente aceitou" icon={<CheckCircle2 className="h-3.5 w-3.5" />} variant="default" />
                    <StatusButton proposal={p} status="rejected" label="Cliente recusou" icon={<XCircle className="h-3.5 w-3.5" />} needsReason />
                    <StatusButton proposal={p} status="cancelled" label="Cancelar" icon={<XCircle className="h-3.5 w-3.5" />} needsReason variant="ghost" />
                  </>
                ) : null}
                {p.status === "accepted" && p.contractId ? (
                  <Link href={`/cartas-de-credito/carteira/${p.contractId}`} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-accent hover:underline">
                    Ver a operação criada →
                  </Link>
                ) : null}
                {p.status === "accepted" && !p.contractId && canCreateOperation ? (
                  <Link
                    href={`/cartas-de-credito/nova-operacao?oportunidade=${opportunityId}&proposta=${p.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" /> Criar operação de carta
                  </Link>
                ) : null}
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </motion.section>
  );
}
