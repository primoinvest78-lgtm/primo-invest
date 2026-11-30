"use client";

import { ChevronDown, Paperclip, Search } from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";

import {
  CancelEntryDialog,
  EntryFormDialog,
  MovementHistory,
  PaymentDialog,
  ReceiptButton,
  StageBadge,
} from "@/components/finance/entry-dialogs";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import {
  allocationAmounts,
  isOverdue,
  KIND_LABEL,
  NATURE_LABEL,
  remaining,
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
}: {
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  costCenters: FinanceCostCenter[];
  today: string;
  canWrite: boolean;
  organizationId: string;
}) {
  const [status, setStatus] = useState<string>("open");
  const [kind, setKind] = useState<string>(ALL);
  const [category, setCategory] = useState<string>(ALL);
  const [center, setCenter] = useState<string>(ALL);
  const [q, setQ] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const centerName = useMemo(() => new Map(costCenters.map((c) => [c.id, c.name])), [costCenters]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return entries
      .filter((e) => {
        if (status === "open" && e.status !== "planned") return false;
        if (status === "overdue" && !isOverdue(e, today)) return false;
        if (status === "partial" && !(e.status === "planned" && e.paidAmount > 0)) return false;
        if (status === "settled" && e.status !== "settled") return false;
        if (status === "cancelled" && e.status !== "cancelled") return false;
        if (kind !== ALL && e.kind !== kind) return false;
        if (category !== ALL && e.categoryId !== category) return false;
        if (center !== ALL && !e.allocations.some((a) => a.costCenterId === center)) return false;
        if (term && !`${e.description} ${e.counterparty ?? ""} ${e.categoryName}`.toLowerCase().includes(term)) return false;
        return true;
      })
      .sort((a, b) => (status === "settled" ? (b.settledOn ?? "").localeCompare(a.settledOn ?? "") : a.dueDate.localeCompare(b.dueDate)));
  }, [entries, status, kind, category, center, q, today]);

  // Em aberto conta o que falta; quitado conta o que foi pago; cancelado não conta.
  const shown = (e: FinanceEntry) => (e.status === "cancelled" ? 0 : e.status === "settled" ? e.paidAmount : remaining(e));
  const total = rows.reduce((s, e) => s + (e.kind === "income" ? 1 : -1) * shown(e), 0);

  return (
    <div className="space-y-4">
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
            options: [["open", "Em aberto"], ["overdue", "Vencidos/atrasados"], ["partial", "Parcialmente pagos"], ["settled", "Quitados"], ["cancelled", "Cancelados"], [ALL, "Todos"]],
          },
          { label: "Tipo", value: kind, set: setKind, options: [[ALL, "Receitas e despesas"], ["income", "Receitas"], ["expense", "Despesas"]] },
          { label: "Categoria", value: category, set: setCategory, options: [[ALL, "Todas"], ...categories.map((c) => [c.id, `${c.name} (${KIND_LABEL[c.kind].toLowerCase()})`])] },
          { label: "Área", value: center, set: setCenter, options: [[ALL, "Todas"], ...costCenters.map((c) => [c.id, c.name])] },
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
        {canWrite ? <EntryFormDialog categories={categories} accounts={accounts} costCenters={costCenters} today={today} /> : null}
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <p className="text-sm text-card-beige-muted-foreground">
          {rows.length} {rows.length === 1 ? "lançamento" : "lançamentos"} · saldo da lista{" "}
          <strong className={total >= 0 ? "text-success" : "text-destructive"}>{formatCurrencyBRL(total)}</strong>
          <span className="ml-1 text-[11px]">(em aberto pelo que falta; quitados pelo que foi pago)</span>
        </p>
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
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i * 0.02, 0.3) }}
                className={[
                  "card-premium rounded-2xl border-l-4 p-4 transition-all duration-200 hover:-translate-y-0.5",
                  e.status === "cancelled" ? "border-l-border opacity-70" : e.kind === "income" ? "border-l-success" : "border-l-destructive",
                ].join(" ")}
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                      {e.description}
                      <StageBadge entry={e} today={today} />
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
                      <EntryFormDialog categories={categories} accounts={accounts} costCenters={costCenters} today={today} entry={e} />
                    ) : null}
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
