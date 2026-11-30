"use client";

import { Ban, CheckCircle2, FileUp, Loader2, Paperclip, Pencil, Plus, Search } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  attachFinanceReceipt,
  cancelFinanceEntry,
  createFinanceEntries,
  settleFinanceEntry,
  updateFinanceEntry,
} from "@/lib/actions/finance";
import { createClient } from "@/lib/supabase/client";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import {
  isOverdue,
  KIND_LABEL,
  STATUS_LABEL,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceEntry,
  type FinanceKind,
} from "@/lib/utils/finance";

const NONE = "none";
const ALL = "all";

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "space-y-1 sm:col-span-2" : "space-y-1"}>
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function ErrorBox({ error }: { error: string | null }) {
  return error ? (
    <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p>
  ) : null;
}

/** Novo lançamento ou edição de um lançamento EM ABERTO. */
function EntryFormDialog({
  categories,
  accounts,
  today,
  entry,
}: {
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  today: string;
  entry?: FinanceEntry;
}) {
  const router = useRouter();
  const editing = Boolean(entry);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FinanceKind>(entry?.kind ?? "expense");
  const [categoryId, setCategoryId] = useState(entry?.categoryId ?? NONE);
  const [accountId, setAccountId] = useState(entry?.accountId ?? NONE);
  const [description, setDescription] = useState(entry?.description ?? "");
  const [amount, setAmount] = useState(entry ? String(entry.amount) : "");
  const [dueDate, setDueDate] = useState(entry?.dueDate ?? today);
  const [counterparty, setCounterparty] = useState(entry?.counterparty ?? "");
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const [repeat, setRepeat] = useState("1");
  const [settledNow, setSettledNow] = useState(false);
  const [settledOn, setSettledOn] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const kindCats = categories.filter((c) => c.kind === kind && (c.isActive || c.id === entry?.categoryId));
  const activeAccounts = accounts.filter((a) => a.isActive || a.id === entry?.accountId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (categoryId === NONE) return setError("Escolha a categoria.");
    const value = Number(amount.replace(",", "."));
    setSaving(true);
    const result = editing
      ? await updateFinanceEntry({
          id: entry!.id,
          description,
          categoryId,
          accountId: accountId === NONE ? null : accountId,
          amount: value,
          dueDate,
          counterparty,
          notes,
        })
      : await createFinanceEntries({
          kind,
          description,
          categoryId,
          accountId: accountId === NONE ? null : accountId,
          amount: value,
          dueDate,
          counterparty,
          notes,
          repeatMonths: Number(repeat),
          settledNow,
          settledOn: settledNow ? settledOn : null,
        });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(n) => {
        setOpen(n);
        setError(null);
      }}
    >
      {editing ? (
        <DialogTrigger render={<Button variant="ghost" size="sm" aria-label="Editar lançamento" />}>
          <Pencil className="h-3.5 w-3.5" /> Editar
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button className="h-10 gap-2 rounded-xl px-4 font-bold shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
          <Plus className="h-4 w-4" /> Novo lançamento
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar lançamento" : "Novo lançamento"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing ? (
            <div className="grid grid-cols-2 gap-2">
              {(["expense", "income"] as FinanceKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => {
                    setKind(k);
                    setCategoryId(NONE);
                  }}
                  className={[
                    "rounded-xl border px-3 py-2.5 text-sm font-bold transition-all",
                    kind === k
                      ? k === "income"
                        ? "border-success bg-success/15 text-foreground"
                        : "border-destructive bg-destructive/12 text-foreground"
                      : "border-border text-card-beige-muted-foreground hover:border-primary/50",
                  ].join(" ")}
                >
                  {k === "income" ? "Receita (a receber)" : "Despesa (a pagar)"}
                </button>
              ))}
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Descrição *" wide>
              <Input id="fin-description" value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={200} />
            </Field>
            <Field label="Categoria *">
              <Select value={categoryId} onValueChange={(v) => setCategoryId(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Escolha</SelectItem>
                  {kindCats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Valor (R$) *">
              <Input id="fin-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="0,00" />
            </Field>
            <Field label="Vencimento *">
              <Input id="fin-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </Field>
            <Field label="Conta">
              <Select value={accountId} onValueChange={(v) => setAccountId(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Definir na baixa</SelectItem>
                  {activeAccounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label={kind === "income" ? "Quem paga" : "Quem recebe"} wide>
              <Input id="fin-counterparty" value={counterparty} onChange={(e) => setCounterparty(e.target.value)} maxLength={160} placeholder="Ex.: imobiliária, fornecedor, cliente" />
            </Field>
            {!editing ? (
              <>
                <Field label="Repetir todo mês">
                  <Select value={repeat} onValueChange={(v) => setRepeat(String(v ?? "1"))}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Não repetir</SelectItem>
                      {[2, 3, 6, 12, 24, 36].map((n) => <SelectItem key={n} value={String(n)}>{n} meses</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <div className="flex items-end">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm transition-colors hover:border-primary/50">
                    <input type="checkbox" checked={settledNow} onChange={(e) => setSettledNow(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
                    {kind === "income" ? "Já recebido" : "Já pago"}
                  </label>
                </div>
                {settledNow ? (
                  <Field label={kind === "income" ? "Recebido em *" : "Pago em *"}>
                    <Input id="fin-settled" type="date" value={settledOn} onChange={(e) => setSettledOn(e.target.value)} required />
                  </Field>
                ) : null}
              </>
            ) : null}
            <Field label="Observações" wide>
              <Textarea id="fin-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </Field>
          </div>
          {!editing && Number(repeat) > 1 ? (
            <p className="text-[11px] text-card-beige-muted-foreground">
              Serão criados {repeat} lançamentos, um por mês, a partir do vencimento informado.{settledNow ? " Só o primeiro entra como pago." : ""}
            </p>
          ) : null}
          <ErrorBox error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Salvar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SettleDialog({ entry, accounts, today }: { entry: FinanceEntry; accounts: FinanceAccount[]; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(String(entry.amount));
  const [accountId, setAccountId] = useState(entry.accountId ?? NONE);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (accountId === NONE) return setError("Escolha a conta.");
    setSaving(true);
    const r = await settleFinanceEntry({ id: entry.id, settledOn: date, amount: Number(amount.replace(",", ".")), accountId });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <CheckCircle2 className="h-3.5 w-3.5" /> {entry.kind === "income" ? "Receber" : "Pagar"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{entry.kind === "income" ? "Registrar recebimento" : "Registrar pagamento"}</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">{entry.description} · previsto {formatCurrencyBRL(entry.amount)} em {formatDate(entry.dueDate)}</p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label="Data *"><Input id="settle-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label="Valor (R$) *"><Input id="settle-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
          <Field label="Conta *">
            <Select value={accountId} onValueChange={(v) => setAccountId(String(v ?? NONE))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Escolha</SelectItem>
                {accounts.filter((a) => a.isActive).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <p className="text-[11px] text-card-beige-muted-foreground">Depois da baixa o lançamento não muda mais. Para desfazer, use Estornar (com motivo).</p>
          <ErrorBox error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Confirmar baixa</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({ entry }: { entry: FinanceEntry }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const reversal = entry.status === "settled";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const r = await cancelFinanceEntry({ id: entry.id, reason });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="text-destructive" />}>
        <Ban className="h-3.5 w-3.5" /> {reversal ? "Estornar" : "Cancelar"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{reversal ? "Estornar lançamento baixado" : "Cancelar lançamento"}</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">{entry.description} · {formatCurrencyBRL(entry.settledAmount ?? entry.amount)}</p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <p className="text-body-sm text-foreground">
            {reversal
              ? "O valor sai do saldo e do resultado. O lançamento continua no histórico, marcado como cancelado. Se o pagamento foi feito de outro jeito, lance de novo depois."
              : "O lançamento continua no histórico, marcado como cancelado, e deixa de contar em tudo."}
          </p>
          <Field label="Motivo * (mínimo 10 caracteres)">
            <Textarea id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} required minLength={10} />
          </Field>
          <ErrorBox error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Voltar</Button>
            <Button type="submit" variant="destructive" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {reversal ? "Estornar" : "Cancelar lançamento"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReceiptButton({ entry, organizationId }: { entry: FinanceEntry; organizationId: string }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const path = `${organizationId}/financeiro/${entry.id}/${Date.now()}-${file.name}`;
      const { error: upErr } = await createClient().storage.from("documents").upload(path, file);
      if (upErr) throw upErr;
      const r = await attachFinanceReceipt({ entryId: entry.id, name: file.name, storagePath: path, fileSize: file.size, mimeType: file.type });
      if (!r.ok) setError(r.error);
      else router.refresh();
    } catch {
      setError("Não foi possível enviar o comprovante.");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <>
      <input ref={ref} type="file" className="hidden" accept="application/pdf,image/*" onChange={(e) => onFile(e.target.files?.[0])} />
      <Button variant="ghost" size="sm" onClick={() => ref.current?.click()} disabled={busy} title={error ?? undefined}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : entry.documentId ? <Paperclip className="h-3.5 w-3.5" /> : <FileUp className="h-3.5 w-3.5" />}
        {entry.documentId ? "Trocar comprovante" : "Comprovante"}
      </Button>
      {error ? <span className="text-[11px] text-destructive">{error}</span> : null}
    </>
  );
}

/**
 * Lançamentos do Financeiro da Primo Invest (Etapa 4a): lista com filtros e
 * as ações sempre à vista em cada linha.
 */
export function EntriesView({
  entries,
  categories,
  accounts,
  today,
  canWrite,
  organizationId,
}: {
  entries: FinanceEntry[];
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  today: string;
  canWrite: boolean;
  organizationId: string;
}) {
  const [status, setStatus] = useState<string>("open");
  const [kind, setKind] = useState<string>(ALL);
  const [category, setCategory] = useState<string>(ALL);
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return entries
      .filter((e) => {
        if (status === "open" && e.status !== "planned") return false;
        if (status === "overdue" && !isOverdue(e, today)) return false;
        if (status === "settled" && e.status !== "settled") return false;
        if (status === "cancelled" && e.status !== "cancelled") return false;
        if (kind !== ALL && e.kind !== kind) return false;
        if (category !== ALL && e.categoryId !== category) return false;
        if (term && !`${e.description} ${e.counterparty ?? ""} ${e.categoryName}`.toLowerCase().includes(term)) return false;
        return true;
      })
      .sort((a, b) => (status === "settled" ? (b.settledOn ?? "").localeCompare(a.settledOn ?? "") : a.dueDate.localeCompare(b.dueDate)));
  }, [entries, status, kind, category, q, today]);

  const total = rows.reduce((s, e) => s + (e.kind === "income" ? 1 : -1) * (e.status === "settled" ? e.settledAmount ?? e.amount : e.amount), 0);

  return (
    <div className="space-y-4">
      <div className="card-premium flex flex-wrap items-end gap-3 rounded-2xl p-4">
        <div className="min-w-[200px] flex-1">
          <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Buscar</label>
          <div className="relative mt-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-card-beige-muted-foreground" />
            <Input id="fin-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Descrição, quem paga/recebe, categoria" className="pl-8" />
          </div>
        </div>
        {[
          { label: "Situação", value: status, set: setStatus, options: [["open", "Em aberto"], ["overdue", "Atrasados"], ["settled", "Baixados"], ["cancelled", "Cancelados"], [ALL, "Todos"]] },
          { label: "Tipo", value: kind, set: setKind, options: [[ALL, "Receitas e despesas"], ["income", "Receitas"], ["expense", "Despesas"]] },
          { label: "Categoria", value: category, set: setCategory, options: [[ALL, "Todas"], ...categories.map((c) => [c.id, `${c.name} (${KIND_LABEL[c.kind].toLowerCase()})`])] },
        ].map((f) => (
          <div key={f.label} className="w-full sm:w-48">
            <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{f.label}</label>
            <Select value={f.value} onValueChange={(v) => f.set(String(v ?? ALL))}>
              <SelectTrigger className="mt-1 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {f.options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        ))}
        {canWrite ? <EntryFormDialog categories={categories} accounts={accounts} today={today} /> : null}
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <p className="text-sm text-card-beige-muted-foreground">
          {rows.length} {rows.length === 1 ? "lançamento" : "lançamentos"} · saldo da lista{" "}
          <strong className={total >= 0 ? "text-success" : "text-destructive"}>{formatCurrencyBRL(total)}</strong>
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center text-body-sm text-card-beige-muted-foreground">
          Nenhum lançamento com este filtro.{canWrite ? " Use “Novo lançamento” para começar." : ""}
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((e, i) => {
            const overdue = isOverdue(e, today);
            return (
              <motion.div
                key={e.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i * 0.02, 0.3) }}
                className={[
                  "card-premium flex flex-col gap-3 rounded-2xl border-l-4 p-4 transition-all duration-200 hover:-translate-y-0.5 md:flex-row md:items-center md:justify-between",
                  e.status === "cancelled" ? "border-l-border opacity-70" : e.kind === "income" ? "border-l-success" : "border-l-destructive",
                ].join(" ")}
              >
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {e.description}
                    {overdue ? <span className="ml-2 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-bold text-destructive">Atrasado</span> : null}
                  </p>
                  <p className="mt-0.5 text-xs text-card-beige-muted-foreground">
                    {KIND_LABEL[e.kind]} · {e.categoryName} · {STATUS_LABEL[e.status]}
                    {e.status === "settled" ? ` em ${formatDate(e.settledOn)}` : ` · vence ${formatDate(e.dueDate)}`}
                    {e.accountName ? ` · ${e.accountName}` : ""}
                    {e.counterparty ? ` · ${e.counterparty}` : ""}
                  </p>
                  {e.status === "cancelled" && e.cancelReason ? <p className="mt-0.5 text-xs text-card-beige-muted-foreground">Motivo: {e.cancelReason}</p> : null}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5 md:justify-end">
                  <span className={`mr-2 text-base font-bold tabular-nums ${e.status === "cancelled" ? "text-card-beige-muted-foreground line-through" : e.kind === "income" ? "text-success" : "text-destructive"}`}>
                    {e.kind === "income" ? "+" : "−"} {formatCurrencyBRL(e.status === "settled" ? e.settledAmount ?? e.amount : e.amount)}
                  </span>
                  {canWrite && e.status === "planned" ? (
                    <>
                      <SettleDialog entry={e} accounts={accounts} today={today} />
                      <EntryFormDialog categories={categories} accounts={accounts} today={today} entry={e} />
                    </>
                  ) : null}
                  {canWrite && e.status !== "cancelled" ? <ReceiptButton entry={e} organizationId={organizationId} /> : null}
                  {!canWrite && e.documentId ? <span className="inline-flex items-center gap-1 text-xs text-card-beige-muted-foreground"><Paperclip className="h-3 w-3" /> comprovante</span> : null}
                  {canWrite && e.status !== "cancelled" ? <CancelDialog entry={e} /> : null}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
