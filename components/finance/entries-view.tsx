"use client";

import { ChevronDown, Download, Paperclip, Search } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  CancelEntryDialog,
  EntryFormDialog,
  MovementHistory,
  PaymentDialog,
  RecurrenceDialog,
  ReminderButton,
  ReceiptButton,
  StageBadge,
} from "@/components/finance/entry-dialogs";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { csvDate, downloadCsv, type CsvCell } from "@/lib/utils/csv";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import {
  allocationAmounts,
  entryStage,
  METHOD_LABEL,
  stageLabel,
  KIND_LABEL,
  matchesSituation,
  NATURE_LABEL,
  remaining,
  SITUATION_LABEL,
  monthLabel,
  touchesMonth,
  type FinanceKind,
  type FinanceNature,
  type Situation,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceCostCenter,
  type FinanceEntry,
  type FinanceMovement,
} from "@/lib/utils/finance";

const ALL = "all";

/**
 * Lançamentos da Gestão Financeira: lista com filtros, situação calculada
 * (prevista, a vencer, vencida, parcial, paga, cancelada), histórico de
 * pagamentos de cada lançamento e as ações sempre à vista.
 */
export function EntriesView({
  entries,
  movements,
  categories,
  accounts,
  costCenters,
  today,
  canWrite,
  organizationId,
  lockKind,
  initial = {},
  situations = ["open", "overdue", "today", "7d", "30d", "partial", "settled", "cancelled", "all"],
  dueSummary = false,
  natureSummary = false,
  operations = [],
}: {
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  costCenters: FinanceCostCenter[];
  today: string;
  canWrite: boolean;
  organizationId: string;
  /** Telas de Receitas/Despesas/Contas a pagar/a receber: um tipo só. */
  lockKind?: FinanceKind;
  /** Filtros iniciais vindos do link (?situacao=, ?categoria=, ?area=, ?tipo=, ?natureza=, ?id=). */
  initial?: { situation?: Situation; kind?: FinanceKind; categoryId?: string; centerId?: string | "none"; nature?: FinanceNature | "none"; focusId?: string; month?: string; noReceipt?: boolean };
  situations?: Situation[];
  /** Faixa de vencimentos clicável no topo (Contas a pagar / a receber). */
  dueSummary?: boolean;
  /** Faixa Fixas · Variáveis · Extraordinárias · Compra de bens · Sem tipo (tela Despesas). */
  natureSummary?: boolean;
  /** Operações de carta para o campo do formulário (item 14). */
  operations?: { id: string; label: string; clientId: string | null }[];
}) {
  const [status, setStatus] = useState<string>(initial.focusId ? "all" : (initial.situation ?? "open"));
  const [kind, setKind] = useState<string>(lockKind ?? initial.kind ?? ALL);
  const [category, setCategory] = useState<string>(initial.categoryId ?? ALL);
  const [center, setCenter] = useState<string>(initial.centerId ?? ALL);
  const [nature, setNature] = useState<string>(initial.nature ?? ALL);
  const [q, setQ] = useState("");
  const [expanded, setExpanded] = useState<string | null>(initial.focusId ?? null);
  const centerName = useMemo(() => new Map(costCenters.map((c) => [c.id, c.name])), [costCenters]);
  const focusId = initial.focusId;
  const [month, setMonth] = useState<string | null>(initial.month ?? null);
  const [noReceipt, setNoReceipt] = useState(Boolean(initial.noReceipt));
  const pathname = usePathname();

  // Link para um lançamento específico (?id=): rola até ele e abre o histórico.
  useEffect(() => {
    if (!focusId) return;
    const t = setTimeout(() => document.getElementById(`entry-${focusId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
    return () => clearTimeout(t);
  }, [focusId]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return entries
      .filter((e) => {
        if (focusId && e.id !== focusId) return false;
        if (!matchesSituation(e, status as Situation, today)) return false;
        if (kind !== ALL && e.kind !== kind) return false;
        if (nature === "none" ? e.nature !== null : nature !== ALL && e.nature !== nature) return false;
        if (month && !touchesMonth(e, movements, month)) return false;
        if (noReceipt && (e.documentId || !(e.paidAmount > 0))) return false;
        if (category !== ALL && e.categoryId !== category) return false;
        if (center === "none" ? e.allocations.length > 0 : center !== ALL && !e.allocations.some((a) => a.costCenterId === center)) return false;
        if (term && !`${e.description} ${e.counterparty ?? ""} ${e.categoryName}`.toLowerCase().includes(term)) return false;
        return true;
      })
      .sort((a, b) => (status === "settled" ? (b.settledOn ?? "").localeCompare(a.settledOn ?? "") : a.dueDate.localeCompare(b.dueDate)));
  }, [entries, movements, status, kind, category, center, nature, q, today, focusId, month, noReceipt]);

  // Em aberto conta o que falta; quitado conta o que foi pago; cancelado não conta.
  const shown = (e: FinanceEntry) => (e.status === "cancelled" ? 0 : e.status === "settled" ? e.paidAmount : remaining(e));
  const total = rows.reduce((s, e) => s + (e.kind === "income" ? 1 : -1) * shown(e), 0);

  /** Planilha (CSV, abre no Excel) exatamente da lista filtrada na tela. */
  function exportList() {
    const data: CsvCell[][] = [
      ["Tipo", "Situação", "Descrição", "Categoria", "Tipo da despesa", "Área", "Fornecedor/pagador", "Competência", "Vencimento", "Valor", "Já pago/recebido", "Falta", "Conta", "Forma de pagamento", "Quitado em", "Exemplo"],
      ...rows.map((e) => [
        KIND_LABEL[e.kind],
        stageLabel(entryStage(e, today), e.kind),
        e.description,
        e.categoryName,
        e.nature ? NATURE_LABEL[e.nature] : "",
        allocationAmounts(e.amount, e.allocations).map((a) => `${centerName.get(a.costCenterId) ?? "—"} ${a.amount.toFixed(2).replace(".", ",")}`).join(" / "),
        e.counterparty ?? "",
        csvDate(e.competenceDate),
        csvDate(e.dueDate),
        e.amount,
        e.paidAmount,
        remaining(e),
        e.accountName ?? "",
        e.paymentMethod ? METHOD_LABEL[e.paymentMethod] : "",
        csvDate(e.settledOn),
        e.isSample ? "sim" : "",
      ]),
    ];
    const name = lockKind === "income" ? "receitas" : lockKind === "expense" ? "despesas" : "lancamentos";
    downloadCsv(`${name}-${today}.csv`, data);
  }

  const buckets = dueSummary
    ? (["overdue", "today", "7d", "30d", "open"] as Situation[]).map((sit) => {
        const list = entries.filter((e) => (!lockKind || e.kind === lockKind) && matchesSituation(e, sit, today));
        return { sit, count: list.length, total: list.reduce((acc, e) => acc + remaining(e), 0) };
      })
    : [];
  const BUCKET_LABEL: Partial<Record<Situation, string>> = {
    overdue: lockKind === "income" ? "Em atraso" : "Vencidas",
    today: "Vencem hoje",
    "7d": "Próximos 7 dias",
    "30d": "Próximos 30 dias",
    open: "Total em aberto",
  };

  const thisMonth = today.slice(0, 7);
  const natureBuckets = natureSummary
    ? ([...(Object.keys(NATURE_LABEL) as FinanceNature[]), "none"] as (FinanceNature | "none")[]).map((n) => {
        const list = entries.filter(
          (e) => e.kind === "expense" && e.status !== "cancelled" && (e.competenceDate || e.dueDate).slice(0, 7) === thisMonth && (n === "none" ? !e.nature : e.nature === n),
        );
        return { n, count: list.length, total: list.reduce((acc, e) => acc + e.amount, 0) };
      })
    : [];
  const NATURE_HELP: Record<FinanceNature | "none", string> = {
    fixed: "existem todo mês",
    variable: "acompanham o movimento",
    extraordinary: "fora do comum",
    asset: "bens da empresa",
    none: "falta classificar",
  };

  return (
    <div className="space-y-4">
      {natureSummary ? (
        <section className="space-y-2">
          <p className="px-1 text-xs font-bold uppercase tracking-[0.12em] text-card-beige-muted-foreground">
            Custos fixos e variáveis — despesas deste mês ({monthLabel(thisMonth)}) por tipo · clique para filtrar
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {natureBuckets.map((b, i) => (
              <motion.button
                key={b.n}
                type="button"
                onClick={() => {
                  setNature(nature === b.n ? ALL : b.n);
                  setStatus("all");
                }}
                aria-pressed={nature === b.n}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.04 }}
                className={[
                  "card-premium rounded-2xl p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg",
                  nature === b.n ? "ring-2 ring-primary" : "",
                ].join(" ")}
              >
                <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                  {b.n === "none" ? "Sem tipo" : b.n === "fixed" ? "Despesas fixas" : b.n === "variable" ? "Despesas variáveis" : NATURE_LABEL[b.n]}
                </span>
                <span className={`mt-1 block text-xl font-bold tabular-nums ${b.n === "none" && b.count ? "text-warning" : "text-foreground"}`}><AnimatedNumber value={formatCurrencyBRL(b.total)} /></span>
                <span className="block text-[11px] text-card-beige-muted-foreground">
                  {b.count} {b.count === 1 ? "despesa" : "despesas"} · {NATURE_HELP[b.n]}
                </span>
              </motion.button>
            ))}
          </div>
        </section>
      ) : null}
      {dueSummary ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {buckets.map((b, i) => (
            <motion.button
              key={b.sit}
              type="button"
              onClick={() => setStatus(b.sit)}
              aria-pressed={status === b.sit}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: i * 0.04 }}
              className={[
                "card-premium rounded-2xl p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg",
                status === b.sit ? "ring-2 ring-primary" : "",
              ].join(" ")}
            >
              <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-card-beige-muted-foreground">{BUCKET_LABEL[b.sit]}</span>
              <span className={`mt-1 block text-xl font-bold tabular-nums ${b.sit === "overdue" && b.count ? "text-destructive" : "text-foreground"}`}>
                <AnimatedNumber value={formatCurrencyBRL(b.total)} />
              </span>
              <span className="block text-[11px] text-card-beige-muted-foreground">{b.count} {b.count === 1 ? "lançamento" : "lançamentos"} · ver lista</span>
            </motion.button>
          ))}
        </div>
      ) : null}
      <div className="card-premium flex flex-wrap items-end gap-3 rounded-2xl p-4">
        <div className="min-w-[200px] flex-1">
          <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Buscar</label>
          <div className="relative mt-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-card-beige-muted-foreground" />
            <Input id="fin-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Descrição, fornecedor/pagador, categoria" className="pl-8" />
          </div>
        </div>
        {[
          {
            label: "Situação",
            value: status,
            set: setStatus,
            options: situations.map((s) => [s, SITUATION_LABEL[s]]),
          },
          ...(lockKind ? [] : [{ label: "Tipo", value: kind, set: setKind, options: [[ALL, "Receitas e despesas"], ["income", "Receitas"], ["expense", "Despesas"]] }]),
          {
            label: "Categoria",
            value: category,
            set: setCategory,
            options: [[ALL, "Todas"], ...categories.filter((c) => !lockKind || c.kind === lockKind).map((c) => [c.id, lockKind ? c.name : `${c.name} (${KIND_LABEL[c.kind].toLowerCase()})`])],
          },
          ...(lockKind !== "income"
            ? [{ label: "Tipo da despesa", value: nature, set: setNature, options: [[ALL, "Todos"], ...(Object.keys(NATURE_LABEL) as FinanceNature[]).map((n) => [n, NATURE_LABEL[n]]), ["none", "Sem tipo"]] }]
            : []),
          { label: "Área", value: center, set: setCenter, options: [[ALL, "Todas"], ...costCenters.map((c) => [c.id, c.name]), ["none", "Sem área"]] },
        ].map((f) => (
          <div key={f.label} className="w-full sm:w-44">
            <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{f.label}</label>
            <Select value={f.value} onValueChange={(v) => f.set(String(v ?? ALL))}>
              <SelectTrigger className="mt-1 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {f.options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        ))}
        {canWrite ? (
          <EntryFormDialog
            categories={categories}
            accounts={accounts}
            costCenters={costCenters}
            today={today}
            history={entries}
            operations={operations}
            defaultKind={lockKind ?? "expense"}
            lockKind={Boolean(lockKind)}
            triggerLabel={lockKind === "income" ? "Nova receita" : lockKind === "expense" ? "Nova despesa" : undefined}
          />
        ) : null}
      </div>
      {month || noReceipt ? (
        <div className="flex flex-wrap items-center gap-2 px-1 text-xs">
          <span className="font-semibold text-card-beige-muted-foreground">Filtro do fechamento:</span>
          {month ? (
            <button type="button" onClick={() => setMonth(null)} className="rounded-full border border-primary/50 bg-primary/10 px-2.5 py-1 font-semibold text-foreground">
              Mês {monthLabel(month)} ✕
            </button>
          ) : null}
          {noReceipt ? (
            <button type="button" onClick={() => setNoReceipt(false)} className="rounded-full border border-primary/50 bg-primary/10 px-2.5 py-1 font-semibold text-foreground">
              Pagos sem comprovante ✕
            </button>
          ) : null}
          <Link href="/financeiro/fechamento" className="font-semibold text-accent hover:underline">Voltar ao fechamento</Link>
        </div>
      ) : null}
      {focusId ? (
        <p className="px-1 text-xs text-card-beige-muted-foreground">
          Mostrando um lançamento específico.{" "}
          <Link href={pathname} className="font-semibold text-accent hover:underline">Ver a lista completa</Link>
        </p>
      ) : null}

      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <p className="text-sm text-card-beige-muted-foreground">
          {rows.length} {rows.length === 1 ? "lançamento" : "lançamentos"} · saldo da lista{" "}
          <strong className={total >= 0 ? "text-success" : "text-destructive"}>{formatCurrencyBRL(total)}</strong>
          <span className="ml-1 text-[11px]">(em aberto pelo que falta; quitados pelo que foi pago)</span>
        </p>
        {rows.length ? (
          <button type="button" onClick={exportList} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/60">
            <Download className="h-3.5 w-3.5" /> Baixar planilha desta lista
          </button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center text-body-sm text-card-beige-muted-foreground">
          Nenhum lançamento com este filtro.{canWrite ? " Use “Novo lançamento” para começar." : ""}
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((e, i) => {
            const open = expanded === e.id;
            const left = remaining(e);
            const areas = allocationAmounts(e.amount, e.allocations);
            return (
              <motion.div
                key={e.id}
                id={`entry-${e.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i * 0.02, 0.3) }}
                className={[
                  "card-premium rounded-2xl border-l-4 p-4 transition-all duration-200 hover:-translate-y-0.5",
                  e.status === "cancelled" ? "border-l-border opacity-70" : e.kind === "income" ? "border-l-success" : "border-l-destructive",
                  focusId === e.id ? "ring-2 ring-primary" : "",
                ].join(" ")}
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                      {e.description}
                      <StageBadge entry={e} today={today} />
                      {e.isSample ? <span className="rounded-full border border-primary/50 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">Exemplo</span> : null}
                      {e.contractId ? (
                        <Link href={`/cartas-de-credito/carteira/${e.contractId}`} className="rounded-full bg-info/15 px-2 py-0.5 text-[10px] font-bold uppercase text-foreground hover:underline">
                          {e.origin === "operacao" ? "Da operação de carta →" : "Ligada à operação de carta →"}
                        </Link>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs text-card-beige-muted-foreground">
                      {KIND_LABEL[e.kind]} · {e.categoryName}
                      {e.nature ? ` · ${NATURE_LABEL[e.nature]}` : ""}
                      {e.status === "settled" ? ` · quitado em ${formatDate(e.settledOn)}` : ` · vence ${formatDate(e.dueDate)}`}
                      {e.competenceDate !== e.dueDate ? ` · competência ${formatDate(e.competenceDate)}` : ""}
                      {e.accountName ? ` · ${e.accountName}` : ""}
                      {e.counterparty ? ` · ${e.counterparty}` : ""}
                    </p>
                    {areas.length > 0 ? (
                      <p className="mt-0.5 text-xs text-card-beige-muted-foreground">
                        Área: {areas.map((a) => `${centerName.get(a.costCenterId) ?? "—"}${areas.length > 1 ? ` ${formatCurrencyBRL(a.amount)}` : ""}`).join(" · ")}
                      </p>
                    ) : null}
                    {e.status === "cancelled" && e.cancelReason ? <p className="mt-0.5 text-xs text-card-beige-muted-foreground">Motivo: {e.cancelReason}</p> : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 md:justify-end">
                    <span className="mr-2 text-right">
                      <span className={`block text-base font-bold tabular-nums ${e.status === "cancelled" ? "text-card-beige-muted-foreground line-through" : e.kind === "income" ? "text-success" : "text-destructive"}`}>
                        {e.kind === "income" ? "+" : "−"} {formatCurrencyBRL(e.status === "settled" ? e.paidAmount : e.amount)}
                      </span>
                      {e.status === "planned" && e.paidAmount > 0 ? (
                        <span className="block text-[11px] text-card-beige-muted-foreground">falta {formatCurrencyBRL(left)}</span>
                      ) : null}
                    </span>
                    {canWrite && e.status === "planned" ? <PaymentDialog entry={e} accounts={accounts} today={today} /> : null}
                    {canWrite && e.status !== "cancelled" ? (
                      <EntryFormDialog categories={categories} accounts={accounts} costCenters={costCenters} today={today} entry={e} operations={operations} />
                    ) : null}
                    {canWrite && e.status === "planned" && e.recurrenceGroupId ? (
                      <RecurrenceDialog entry={e} group={entries.filter((x) => x.recurrenceGroupId === e.recurrenceGroupId)} />
                    ) : null}
                    {canWrite && e.status === "planned" ? <ReminderButton entryId={e.id} /> : null}
                    {canWrite && e.status !== "cancelled" ? <ReceiptButton entry={e} organizationId={organizationId} /> : null}
                    {!canWrite && e.documentId ? <span className="inline-flex items-center gap-1 text-xs text-card-beige-muted-foreground"><Paperclip className="h-3 w-3" /> comprovante</span> : null}
                    {canWrite && e.status !== "cancelled" ? <CancelEntryDialog entry={e} /> : null}
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? null : e.id)}
                      aria-expanded={open}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-primary transition-colors hover:bg-primary/10"
                    >
                      Histórico <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                  </div>
                </div>
                {open ? (
                  <div className="mt-3 border-t border-border/60 pt-3">
                    <MovementHistory entry={e} movements={movements} canWrite={canWrite} />
                  </div>
                ) : null}
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
