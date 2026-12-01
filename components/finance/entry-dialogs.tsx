"use client";

import { Ban, BellPlus, CheckCircle2, ChevronDown, FileUp, Loader2, Paperclip, Pencil, Plus, Repeat, Trash2, Undo2 } from "lucide-react";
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
  createDueReminder,
  createFinanceEntries,
  manageRecurrence,
  registerFinancePayment,
  reverseFinanceMovement,
  updateFinanceEntry,
} from "@/lib/actions/finance";
import { createClient } from "@/lib/supabase/client";
import { reportActionError } from "@/lib/utils/action-error";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import {
  allocationAmounts,
  entryStage,
  METHOD_LABEL,
  NATURE_HINT,
  NATURE_LABEL,
  remaining,
  REPEAT_LABEL,
  round,
  sharesFromAmounts,
  STAGE_TONE,
  stageLabel,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceCostCenter,
  type FinanceEntry,
  type FinanceKind,
  type FinanceMovement,
  type FinanceNature,
  type PaymentMethod,
  type RepeatEvery,
} from "@/lib/utils/finance";

const NONE = "none";

export function parseMoney(v: string): number {
  const clean = v.trim().replace(/\s|R\$/g, "");
  // "1.234,56" → 1234.56 ; "1234.56" → 1234.56 ; "1234,5" → 1234.5
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}

function moneyInput(n: number): string {
  return n.toFixed(2).replace(".", ",");
}

export function Field({ label, children, wide, hint }: { label: string; children: React.ReactNode; wide?: boolean; hint?: string }) {
  return (
    <div className={wide ? "space-y-1 sm:col-span-2" : "space-y-1"}>
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
      {hint ? <p className="text-[11px] leading-snug text-card-beige-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function ErrorBox({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">
      {error}
    </p>
  ) : null;
}

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-xl border border-border/70 p-3 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer select-none items-center justify-between text-xs font-bold uppercase tracking-wide text-primary">
        {title}
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </details>
  );
}

const TONE_CLASS: Record<(typeof STAGE_TONE)[keyof typeof STAGE_TONE], string> = {
  muted: "bg-muted text-muted-foreground",
  success: "bg-success/15 text-success",
  warning: "bg-warning/20 text-foreground",
  danger: "bg-destructive/15 text-destructive",
  info: "bg-info/15 text-foreground",
};

export function StageBadge({ entry, today }: { entry: FinanceEntry; today: string }) {
  const stage = entryStage(entry, today);
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE_CLASS[STAGE_TONE[stage]]}`}>
      {stageLabel(stage, entry.kind)}
    </span>
  );
}

/* ───────────────────────── Novo / editar lançamento ───────────────────────── */

type SplitRow = { key: string; costCenterId: string; amount: string };

/** Novo lançamento ou edição (em aberto: tudo; pago: só a classificação). */
export function EntryFormDialog({
  categories,
  accounts,
  costCenters,
  today,
  entry,
  defaultKind = "expense",
  lockKind = false,
  triggerLabel,
  history = [],
  operations = [],
}: {
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  costCenters: FinanceCostCenter[];
  today: string;
  entry?: FinanceEntry;
  defaultKind?: FinanceKind;
  /** Esconde a escolha Receita/Despesa (telas de Receitas e Despesas). */
  lockKind?: boolean;
  triggerLabel?: string;
  /** Lançamentos já feitos: fornecedor conhecido preenche como da última vez (A3). */
  history?: FinanceEntry[];
  /** Operações de carta para ligar o lançamento (item 14). */
  operations?: { id: string; label: string; clientId: string | null }[];
}) {
  const router = useRouter();
  const editing = Boolean(entry);
  const paidEntry = entry?.status === "settled";
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FinanceKind>(entry?.kind ?? defaultKind);
  const [categoryId, setCategoryId] = useState(entry?.categoryId ?? NONE);
  const [nature, setNature] = useState<string>(entry?.nature ?? NONE);
  const [accountId, setAccountId] = useState(entry?.accountId ?? NONE);
  const [description, setDescription] = useState(entry?.description ?? "");
  const [amount, setAmount] = useState(entry ? moneyInput(entry.amount) : "");
  const [dueDate, setDueDate] = useState(entry?.dueDate ?? today);
  const [competence, setCompetence] = useState(entry?.competenceDate ?? "");
  const [method, setMethod] = useState<string>(entry?.paymentMethod ?? NONE);
  const [counterparty, setCounterparty] = useState(entry?.counterparty ?? "");
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const [repeatEvery, setRepeatEvery] = useState<string>("none");
  const [repeatCount, setRepeatCount] = useState("12");
  const [repeatInterval, setRepeatInterval] = useState("2");
  const [settledNow, setSettledNow] = useState(false);
  const [settledOn, setSettledOn] = useState(today);
  const initialSplit = useMemo<SplitRow[]>(() => {
    if (!entry || entry.allocations.length === 0) return [];
    return allocationAmounts(entry.amount, entry.allocations).map((a, i) => ({ key: `s${i}`, costCenterId: a.costCenterId, amount: moneyInput(a.amount) }));
  }, [entry]);
  const [single, setSingle] = useState<string>(entry && entry.allocations.length === 1 ? entry.allocations[0].costCenterId : NONE);
  const [split, setSplit] = useState<SplitRow[]>(initialSplit.length > 1 ? initialSplit : []);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [learned, setLearned] = useState<{ from: FinanceEntry; undo: () => void } | null>(null);
  const [contractId, setContractId] = useState<string>(entry?.contractId ?? NONE);

  /**
   * A3 (versão simples, sem cadastro de regras): ao sair do campo
   * fornecedor/pagador num lançamento NOVO, se ele já apareceu antes, copia
   * a classificação do último lançamento dele — só nos campos ainda vazios.
   */
  function learnFromHistory() {
    if (editing) return;
    const name = counterparty.trim().toLowerCase();
    if (name.length < 2) return;
    const last = history
      .filter((e) => e.kind === kind && e.status !== "cancelled" && (e.counterparty ?? "").trim().toLowerCase() === name)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (!last) return;
    const prev = { categoryId, nature, method, accountId, single, split, description };
    let changed = false;
    if (categoryId === NONE && categories.some((c) => c.id === last.categoryId && c.isActive)) { setCategoryId(last.categoryId); changed = true; }
    if (kind === "expense" && nature === NONE && last.nature) { setNature(last.nature); changed = true; }
    if (method === NONE && last.paymentMethod) { setMethod(last.paymentMethod); changed = true; }
    if (accountId === NONE && last.accountId && accounts.some((a) => a.id === last.accountId && a.isActive)) { setAccountId(last.accountId); changed = true; }
    if (single === NONE && split.length === 0 && last.allocations.length === 1) { setSingle(last.allocations[0].costCenterId); changed = true; }
    if (!description.trim()) { setDescription(last.description.replace(/\s*\(\d+\/\d+\)\s*$/, "")); changed = true; }
    if (!changed) return;
    setLearned({
      from: last,
      undo: () => {
        setCategoryId(prev.categoryId);
        setNature(prev.nature);
        setMethod(prev.method);
        setAccountId(prev.accountId);
        setSingle(prev.single);
        setSplit(prev.split);
        setDescription(prev.description);
        setLearned(null);
      },
    });
  }

  const kindCats = categories.filter((c) => c.kind === kind && (c.isActive || c.id === entry?.categoryId));
  const activeAccounts = accounts.filter((a) => a.isActive || a.id === entry?.accountId);
  const activeCenters = costCenters.filter((c) => c.isActive || entry?.allocations.some((a) => a.costCenterId === c.id));
  const value = parseMoney(amount);
  const splitTotal = round(split.reduce((s, r) => s + (parseMoney(r.amount) || 0), 0));
  const splitting = split.length > 0;

  function pickCategory(id: string) {
    setCategoryId(id);
    const cat = categories.find((c) => c.id === id);
    if (kind === "expense" && cat?.defaultNature && nature === NONE) setNature(cat.defaultNature);
  }

  function startSplit() {
    const half = Number.isFinite(value) && value > 0 ? round(value / 2) : 0;
    setSplit([
      { key: crypto.randomUUID(), costCenterId: single !== NONE ? single : NONE, amount: half ? moneyInput(half) : "" },
      { key: crypto.randomUUID(), costCenterId: NONE, amount: half ? moneyInput(round(value - half)) : "" },
    ]);
  }

  function buildAllocations(): { ok: true; list: { costCenterId: string; share: number }[] } | { ok: false; error: string } {
    if (!splitting) return { ok: true, list: single !== NONE ? [{ costCenterId: single, share: 100 }] : [] };
    if (split.some((r) => r.costCenterId === NONE)) return { ok: false, error: "Escolha a área de cada parte da divisão." };
    if (new Set(split.map((r) => r.costCenterId)).size !== split.length) return { ok: false, error: "A mesma área aparece duas vezes na divisão." };
    if (Math.abs(splitTotal - value) > 0.004) {
      return { ok: false, error: `A divisão soma ${formatCurrencyBRL(splitTotal)}, mas o lançamento é de ${formatCurrencyBRL(value)}. As partes precisam somar o valor total.` };
    }
    return { ok: true, list: sharesFromAmounts(value, split.map((r) => ({ costCenterId: r.costCenterId, amount: parseMoney(r.amount) }))) };
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (categoryId === NONE) return setError("Escolha a categoria.");
    if (!(value > 0)) return setError("Informe um valor maior que zero.");
    const alloc = buildAllocations();
    if (!alloc.ok) return setError(alloc.error);
    const common = {
      description,
      categoryId,
      nature: kind === "expense" && nature !== NONE ? (nature as FinanceNature) : null,
      competenceDate: competence || null,
      paymentMethod: method !== NONE ? (method as PaymentMethod) : null,
      counterparty,
      notes,
      allocations: alloc.list,
      ...(paidEntry ? {} : { contractId: contractId === NONE ? null : contractId, clientId: operations.find((o) => o.id === contractId)?.clientId ?? null }),
    };
    setSaving(true);
    try {
      const result = editing
        ? await updateFinanceEntry({ ...common, id: entry!.id, accountId: accountId === NONE ? null : accountId, amount: value, dueDate })
        : await createFinanceEntries({
            ...common,
            kind,
            accountId: accountId === NONE ? null : accountId,
            amount: value,
            dueDate,
            repeatEvery: repeatEvery === "none" ? "month" : (repeatEvery as RepeatEvery),
            repeatCount: repeatEvery === "none" ? 1 : Math.min(Math.max(Math.trunc(Number(repeatCount) || 1), 1), 60),
            repeatIntervalMonths: repeatEvery === "custom" ? Math.min(Math.max(Math.trunc(Number(repeatInterval) || 1), 1), 24) : undefined,
            settledNow,
            settledOn: settledNow ? settledOn : null,
          });
      if (!result.ok) return setError(result.error);
      setOpen(false);
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível salvar o lançamento.");
    } finally {
      setSaving(false);
    }
  }

  const income = kind === "income";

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
          <Plus className="h-4 w-4" /> {triggerLabel ?? "Novo lançamento"}
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar lançamento" : income && lockKind ? "Nova receita" : !income && lockKind ? "Nova despesa" : "Novo lançamento"}</DialogTitle>
          {paidEntry ? (
            <p className="text-xs text-card-beige-muted-foreground">
              Lançamento já quitado: só a descrição e a classificação mudam. Para mudar valor, datas ou conta, estorne o pagamento no histórico.
            </p>
          ) : null}
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          {!editing && !lockKind ? (
            <div className="grid grid-cols-2 gap-2">
              {(["expense", "income"] as FinanceKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => {
                    setKind(k);
                    setCategoryId(NONE);
                    setNature(NONE);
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
                  {k === "income" ? "Receita (dinheiro que entra)" : "Despesa (dinheiro que sai)"}
                </button>
              ))}
            </div>
          ) : null}

          <Section title="Informações principais">
            <Field label="Descrição *" wide>
              <Input id="fin-description" value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={200} placeholder={income ? "Ex.: Comissão da venda de carta" : "Ex.: Aluguel do escritório"} />
            </Field>
            <Field label={income ? "Quem paga (cliente ou pagador)" : "Fornecedor (quem recebe)"} wide>
              <Input
                id="fin-counterparty"
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                onBlur={learnFromHistory}
                maxLength={160}
                placeholder={income ? "Ex.: nome do cliente" : "Ex.: imobiliária, empresa de software"}
                list={editing ? undefined : "fin-counterparty-options"}
              />
              {!editing ? (
                <datalist id="fin-counterparty-options">
                  {[...new Set(history.filter((e) => e.kind === kind && e.counterparty).map((e) => e.counterparty!.trim()))].slice(0, 200).map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              ) : null}
            </Field>
            {learned ? (
              <p className="flex flex-wrap items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-[12px] text-foreground sm:col-span-2">
                Preenchido como no último lançamento deste {income ? "pagador" : "fornecedor"} ({formatDate(learned.from.dueDate)}). Confira os campos.
                <button type="button" onClick={learned.undo} className="font-semibold text-accent hover:underline">Desfazer</button>
              </p>
            ) : null}
            <Field label="Valor (R$) *">
              <Input id="fin-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="0,00" disabled={paidEntry} />
            </Field>
            <Field label="Vencimento *">
              <Input id="fin-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required disabled={paidEntry} />
            </Field>
            <Field label="Categoria *" wide>
              <Select value={categoryId} onValueChange={(v) => pickCategory(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Escolha</SelectItem>
                  {kindCats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </Section>

          <Section title="Classificação">
            {!income ? (
              <Field label="Tipo da despesa" hint={nature !== NONE ? NATURE_HINT[nature as FinanceNature] : "Fixa, variável, extraordinária ou compra de bens. A categoria já sugere."}>
                <Select value={nature} onValueChange={(v) => setNature(String(v ?? NONE))}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sem tipo</SelectItem>
                    {(Object.keys(NATURE_LABEL) as FinanceNature[]).map((n) => <SelectItem key={n} value={n}>{NATURE_LABEL[n]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
            <Field label="Competência (mês a que pertence)" hint="Em branco = mesmo dia do vencimento. Ex.: aluguel de novembro pago em 5 de dezembro → competência em novembro.">
              <Input id="fin-competence" type="date" value={competence} onChange={(e) => setCompetence(e.target.value)} />
            </Field>
            {operations.length ? (
              <Field label="Operação de carta (opcional)" wide hint="Liga o lançamento a uma operação — ex.: uma despesa comercial daquela venda. O cliente da operação fica ligado também.">
                <Select value={contractId} onValueChange={(v) => setContractId(String(v ?? NONE))} disabled={paidEntry}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Nenhuma</SelectItem>
                    {operations.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
            <div className="space-y-2 sm:col-span-2">
              <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Área da empresa (centro de custo)</label>
              {!splitting ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Select value={single} onValueChange={(v) => setSingle(String(v ?? NONE))}>
                    <SelectTrigger className="w-full sm:flex-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Sem área definida</SelectItem>
                      {activeCenters.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="outline" size="sm" onClick={startSplit} disabled={activeCenters.length < 2}>
                    Dividir entre áreas
                  </Button>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl bg-muted/40 p-3">
                  {split.map((row, i) => (
                    <div key={row.key} className="flex items-center gap-2">
                      <Select
                        value={row.costCenterId}
                        onValueChange={(v) => setSplit((s) => s.map((r) => (r.key === row.key ? { ...r, costCenterId: String(v ?? NONE) } : r)))}
                      >
                        <SelectTrigger className="w-full flex-1" aria-label={`Área ${i + 1}`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>Escolha a área</SelectItem>
                          {activeCenters.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <Input
                        aria-label={`Valor da área ${i + 1}`}
                        inputMode="decimal"
                        className="w-32"
                        value={row.amount}
                        onChange={(e) => setSplit((s) => s.map((r) => (r.key === row.key ? { ...r, amount: e.target.value } : r)))}
                        placeholder="0,00"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="Tirar esta área"
                        onClick={() => setSplit((s) => (s.length <= 2 ? [] : s.filter((r) => r.key !== row.key)))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setSplit((s) => [...s, { key: crypto.randomUUID(), costCenterId: NONE, amount: "" }])}>
                      <Plus className="h-3.5 w-3.5" /> Outra área
                    </Button>
                    <span className={Math.abs(splitTotal - (value || 0)) > 0.004 ? "font-bold text-destructive" : "font-bold text-success"}>
                      Divisão: {formatCurrencyBRL(splitTotal)} de {formatCurrencyBRL(Number.isFinite(value) ? value : 0)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </Section>

          <Section title="Pagamento" defaultOpen={!editing}>
            <Field label={income ? "Conta prevista para receber" : "Conta prevista para pagar"}>
              <Select value={accountId} onValueChange={(v) => setAccountId(String(v ?? NONE))} disabled={paidEntry}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Definir no pagamento</SelectItem>
                  {activeAccounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Forma de pagamento">
              <Select value={method} onValueChange={(v) => setMethod(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Não informada</SelectItem>
                  {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <SelectItem key={m} value={m}>{METHOD_LABEL[m]}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            {!editing ? (
              <>
                <Field label="Repetir">
                  <Select value={repeatEvery} onValueChange={(v) => setRepeatEvery(String(v ?? "none"))}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Não repetir</SelectItem>
                      {(Object.keys(REPEAT_LABEL) as RepeatEvery[]).map((k) => <SelectItem key={k} value={k}>{REPEAT_LABEL[k]}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                {repeatEvery === "custom" ? (
                  <Field label="A cada quantos meses" hint="Ex.: 2 = bimestral; 4 = quadrimestral (de 1 a 24).">
                    <Input id="fin-repeat-interval" type="number" min={1} max={24} value={repeatInterval} onChange={(e) => setRepeatInterval(e.target.value)} />
                  </Field>
                ) : null}
                {repeatEvery !== "none" ? (
                  <Field label="Quantas vezes, ao todo" hint="De 2 a 60. Depois dá para alterar o valor das próximas ou encerrar pelo botão Repetição.">
                    <Input id="fin-repeat-count" type="number" min={2} max={60} value={repeatCount} onChange={(e) => setRepeatCount(e.target.value)} />
                  </Field>
                ) : null}
                <div className="flex items-end">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm transition-colors hover:border-primary/50">
                    <input type="checkbox" checked={settledNow} onChange={(e) => setSettledNow(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
                    {income ? "Já recebido" : "Já pago"}
                  </label>
                </div>
                {settledNow ? (
                  <Field label={income ? "Recebido em *" : "Pago em *"} hint="Escolha também a conta acima: o saldo dela muda nesta data.">
                    <Input id="fin-settled" type="date" value={settledOn} onChange={(e) => setSettledOn(e.target.value)} required />
                  </Field>
                ) : null}
              </>
            ) : null}
          </Section>

          <Section title="Observações" defaultOpen={Boolean(entry?.notes)}>
            <Field label="Observações" wide>
              <Textarea id="fin-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} />
            </Field>
            <p className="text-[11px] text-card-beige-muted-foreground sm:col-span-2">O comprovante é anexado depois de salvar, pelo botão “Comprovante” na lista.</p>
          </Section>

          {!editing && repeatEvery !== "none" && Number(repeatCount) > 1 ? (
            <p className="text-[11px] text-card-beige-muted-foreground">
              Serão criados {Math.min(Number(repeatCount), 60)} lançamentos ({REPEAT_LABEL[repeatEvery as RepeatEvery].toLowerCase()}), a partir do vencimento informado.
              {settledNow ? " Só o primeiro entra como pago." : ""}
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

/* ───────────────────────── Pagamento / recebimento ───────────────────────── */

export function PaymentDialog({ entry, accounts, today }: { entry: FinanceEntry; accounts: FinanceAccount[]; today: string }) {
  const router = useRouter();
  const left = remaining(entry);
  const income = entry.kind === "income";
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(moneyInput(left));
  const [accountId, setAccountId] = useState(entry.accountId ?? NONE);
  const [method, setMethod] = useState<string>(entry.paymentMethod ?? NONE);
  const [settles, setSettles] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const value = parseMoney(amount);
  const partial = Number.isFinite(value) && value > 0 && value < left - 0.004 && !settles;
  const over = Number.isFinite(value) && value > left + 0.004;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (accountId === NONE) return setError("Escolha a conta.");
    if (!(value > 0)) return setError("Informe o valor.");
    if (over && !settles) return setError(`O valor passa do que falta (${formatCurrencyBRL(left)}). Se houve juros ou multa, marque “Quitar o lançamento”.`);
    setSaving(true);
    try {
      const r = await registerFinancePayment({
        entryId: entry.id,
        accountId,
        movedOn: date,
        amount: value,
        settles,
        method: method !== NONE ? (method as PaymentMethod) : null,
        notes,
      });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível registrar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(n) => { setOpen(n); setError(null); }}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <CheckCircle2 className="h-3.5 w-3.5" /> {income ? "Receber" : "Pagar"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{income ? "Registrar recebimento" : "Registrar pagamento"}</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">
            {entry.description} · valor {formatCurrencyBRL(entry.amount)}
            {entry.paidAmount > 0 ? ` · já ${income ? "recebido" : "pago"} ${formatCurrencyBRL(entry.paidAmount)}` : ""} · falta {formatCurrencyBRL(left)}
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data *"><Input id="pay-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
            <Field label="Valor (R$) *"><Input id="pay-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
            <Field label="Conta *">
              <Select value={accountId} onValueChange={(v) => setAccountId(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Escolha</SelectItem>
                  {accounts.filter((a) => a.isActive).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Forma">
              <Select value={method} onValueChange={(v) => setMethod(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Não informada</SelectItem>
                  {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <SelectItem key={m} value={m}>{METHOD_LABEL[m]}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-border px-3 py-2 text-sm transition-colors hover:border-primary/50">
            <input type="checkbox" checked={settles} onChange={(e) => setSettles(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
            <span>
              <strong>Quitar o lançamento</strong> com este valor
              <span className="block text-[11px] text-card-beige-muted-foreground">Use quando houve juros, multa ou desconto e não falta mais nada.</span>
            </span>
          </label>
          {partial ? (
            <p className="rounded-xl bg-warning/15 px-3 py-2 text-[12px] text-foreground">
              {income ? "Recebimento" : "Pagamento"} parcial: depois disso ainda faltará {formatCurrencyBRL(round(left - value))}. O lançamento continua em aberto pelo restante.
            </p>
          ) : null}
          <Field label="Observação">
            <Input id="pay-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
          </Field>
          <p className="text-[11px] text-card-beige-muted-foreground">O saldo da conta muda nesta data. Para desfazer, use “Estornar” no histórico (com motivo).</p>
          <ErrorBox error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Confirmar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Estorno e cancelamento ───────────────────────── */

function ReasonDialog({
  triggerContent,
  triggerClassName,
  title,
  subtitle,
  explanation,
  confirmLabel,
  onConfirm,
}: {
  triggerContent: React.ReactNode;
  triggerClassName: string;
  title: string;
  subtitle: string;
  explanation: string;
  confirmLabel: string;
  onConfirm: (reason: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const r = await onConfirm(reason);
      if (!r.ok) return setError(r.error);
      setOpen(false);
      setReason("");
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível concluir.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(n) => { setOpen(n); setError(null); }}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className={triggerClassName} />}>{triggerContent}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">{subtitle}</p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <p className="text-body-sm text-foreground">{explanation}</p>
          <Field label="Motivo * (mínimo 10 caracteres)">
            <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} required minLength={10} />
          </Field>
          <ErrorBox error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Voltar</Button>
            <Button type="submit" variant="destructive" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {confirmLabel}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CancelEntryDialog({ entry }: { entry: FinanceEntry }) {
  const hasPayments = entry.paidAmount > 0;
  return (
    <ReasonDialog
      triggerClassName="text-destructive"
      triggerContent={<><Ban className="h-3.5 w-3.5" /> Cancelar</>}
      title="Cancelar lançamento"
      subtitle={`${entry.description} · ${formatCurrencyBRL(entry.amount)}`}
      explanation={
        hasPayments
          ? `Os ${entry.kind === "income" ? "recebimentos" : "pagamentos"} já registrados (${formatCurrencyBRL(entry.paidAmount)}) serão estornados junto: saem do saldo e do realizado. O lançamento fica no histórico, marcado como cancelado.`
          : "O lançamento continua no histórico, marcado como cancelado, e deixa de contar em tudo."
      }
      confirmLabel="Cancelar lançamento"
      onConfirm={(reason) => cancelFinanceEntry({ id: entry.id, reason })}
    />
  );
}

/* ───────────────────────── Histórico de pagamentos ───────────────────────── */

export function MovementHistory({ entry, movements, canWrite }: { entry: FinanceEntry; movements: FinanceMovement[]; canWrite: boolean }) {
  const list = movements.filter((m) => m.entryId === entry.id).sort((a, b) => a.movedOn.localeCompare(b.movedOn) || a.createdAt.localeCompare(b.createdAt));
  const responsible = (
    <p className="mb-2 text-[11px] text-card-beige-muted-foreground">
      Lançado por <strong className="text-foreground">{entry.createdByName ?? "—"}</strong> em {formatDate(entry.createdAt.slice(0, 10))}.
      {entry.notes && /\] .+ alterou /.test(entry.notes) ? " Alterações de vencimento e valor ficam registradas nas observações." : ""}
    </p>
  );
  if (list.length === 0) {
    return (
      <>
        {responsible}
        <p className="text-xs text-card-beige-muted-foreground">Nenhum {entry.kind === "income" ? "recebimento" : "pagamento"} registrado ainda.</p>
      </>
    );
  }
  return (
    <>
    {responsible}
    <ul className="space-y-1.5">
      {list.map((m) => (
        <li key={m.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs ${m.status === "reversed" ? "opacity-70" : ""}`}>
          <span>
            <strong className="text-foreground">{formatDate(m.movedOn)}</strong> · {m.accountName}
            {m.method ? ` · ${METHOD_LABEL[m.method]}` : ""}
            {m.settlesEntry && m.status === "active" ? " · quitou o lançamento" : ""}
            {m.notes ? ` · ${m.notes}` : ""}
            {m.status === "reversed" ? <span className="block text-card-beige-muted-foreground">Estornado: {m.reverseReason}</span> : null}
          </span>
          <span className="flex items-center gap-2">
            <strong className={`tabular-nums ${m.status === "reversed" ? "line-through" : ""}`}>{formatCurrencyBRL(m.amount)}</strong>
            {canWrite && m.status === "active" ? (
              <ReasonDialog
                triggerClassName="h-7 text-destructive"
                triggerContent={<><Undo2 className="h-3 w-3" /> Estornar</>}
                title={`Estornar ${entry.kind === "income" ? "recebimento" : "pagamento"}`}
                subtitle={`${entry.description} · ${formatCurrencyBRL(m.amount)} em ${formatDate(m.movedOn)} · ${m.accountName}`}
                explanation="O valor sai do saldo da conta e do realizado. O lançamento volta a ficar em aberto pelo que faltar. A linha continua no histórico, marcada como estornada."
                confirmLabel="Estornar"
                onConfirm={(reason) => reverseFinanceMovement({ id: m.id, reason })}
              />
            ) : null}
          </span>
        </li>
      ))}
    </ul>
    </>
  );
}

/* ───────────────────────── Comprovante ───────────────────────── */

export function ReceiptButton({ entry, organizationId }: { entry: FinanceEntry; organizationId: string }) {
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

/* ───────────────────────── Repetição (5.3) ───────────────────────── */

/** Alterar o valor desta e das próximas, ou encerrar a repetição. */
export function RecurrenceDialog({ entry, group }: { entry: FinanceEntry; group: FinanceEntry[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"amount" | "end">("amount");
  const [amount, setAmount] = useState(moneyInput(entry.amount));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const total = group.length;
  const next = group.filter((e) => e.status === "planned" && e.paidAmount === 0 && e.dueDate >= entry.dueDate);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const r = await manageRecurrence({
        groupId: entry.recurrenceGroupId!,
        fromDueDate: entry.dueDate,
        action: mode,
        amount: parseMoney(amount),
        reason,
      });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível alterar a repetição.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(n) => { setOpen(n); setError(null); }}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
        <Repeat className="h-3.5 w-3.5" /> Repetição
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Repetição</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">
            {entry.description} · parte {entry.recurrenceIndex ?? "?"} de {total} · {next.length} em aberto a partir de {formatDate(entry.dueDate)}
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(["amount", "end"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`rounded-xl border px-3 py-2 text-sm font-bold transition-all ${mode === m ? "border-primary bg-primary/15" : "border-border hover:border-primary/50"}`}
              >
                {m === "amount" ? "Alterar o valor" : "Encerrar"}
              </button>
            ))}
          </div>
          {mode === "amount" ? (
            <Field label="Novo valor desta e das próximas (R$) *" hint="Os lançamentos anteriores e os que já têm pagamento não mudam.">
              <Input id="rec-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </Field>
          ) : (
            <>
              <p className="text-body-sm text-foreground">
                Cancela este e os próximos lançamentos em aberto desta repetição ({next.length}). Os anteriores e os pagos ficam como estão, no histórico.
                Para pausar, encerre agora e lance de novo quando voltar.
              </p>
              <Field label="Motivo * (mínimo 10 caracteres)">
                <Textarea id="rec-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} required minLength={10} />
              </Field>
            </>
          )}
          <ErrorBox error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Voltar</Button>
            <Button type="submit" variant={mode === "end" ? "destructive" : "default"} disabled={saving || next.length === 0}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {mode === "end" ? "Encerrar a repetição" : "Salvar novo valor"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Lembrete em Tarefas (item 14) ───────────────────────── */

export function ReminderButton({ entryId }: { entryId: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function create() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await createDueReminder({ entryId });
      setMsg(r.ok ? { ok: true, text: "Lembrete criado em Tarefas." } : { ok: false, text: r.error });
    } catch (err) {
      reportActionError(err, "Não foi possível criar o lembrete.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="ghost" size="sm" onClick={create} disabled={busy} title="Cria uma tarefa para você com a data do vencimento">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellPlus className="h-3.5 w-3.5" />} Criar lembrete
      </Button>
      {msg ? <span className={`text-[11px] ${msg.ok ? "text-success" : "text-destructive"}`}>{msg.text}</span> : null}
    </>
  );
}
