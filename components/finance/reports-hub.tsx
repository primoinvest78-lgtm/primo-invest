"use client";

import { Download, FileText } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv, type CsvCell } from "@/lib/utils/csv";
import type { FinanceAccount, FinanceCategory, FinanceCostCenter, FinanceEntry, FinanceMovement } from "@/lib/utils/finance";
import { buildReport, defaultReportPeriod, REPORTS, type ReportKey } from "@/lib/utils/finance-reports";

const ALL = "all";

/**
 * Os 12 relatórios gerenciais do pedido (item 11), com filtros de período,
 * categoria, área e conta. Cada um baixa uma planilha (abre no Excel) com os
 * mesmos números das telas. Para PDF, a Central de Relatórios gera o
 * Relatório Financeiro.
 */
export function ReportsHub({
  accounts,
  categories,
  costCenters,
  entries,
  movements,
  today,
}: {
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  costCenters: FinanceCostCenter[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  today: string;
}) {
  const def = defaultReportPeriod(today);
  const [from, setFrom] = useState(def.from);
  const [to, setTo] = useState(def.to);
  const [accountId, setAccountId] = useState(ALL);
  const [categoryId, setCategoryId] = useState(ALL);
  const [centerId, setCenterId] = useState(ALL);

  const filtered = useMemo(() => {
    const areaEntries = centerId === ALL ? null : new Set(entries.filter((e) => e.allocations.some((a) => a.costCenterId === centerId)).map((e) => e.id));
    const es = entries.filter(
      (e) => (accountId === ALL || e.accountId === accountId) && (categoryId === ALL || e.categoryId === categoryId) && (!areaEntries || areaEntries.has(e.id)),
    );
    const ms = movements.filter(
      (m) =>
        (accountId === ALL || m.accountId === accountId) &&
        (categoryId === ALL || m.categoryId === categoryId) &&
        (!areaEntries || (m.entryId !== null && areaEntries.has(m.entryId))),
    );
    return { entries: es, movements: ms, accounts: accountId === ALL ? accounts : accounts.filter((a) => a.id === accountId) };
  }, [entries, movements, accounts, accountId, categoryId, centerId]);

  const [a, b] = from <= to ? [from, to] : [to, from];

  function download(key: ReportKey) {
    const r = buildReport(key, { ...filtered, categories, costCenters, from: a, to: b, today });
    const filters = [
      accountId !== ALL ? `Conta: ${accounts.find((x) => x.id === accountId)?.name}` : null,
      categoryId !== ALL ? `Categoria: ${categories.find((x) => x.id === categoryId)?.name}` : null,
      centerId !== ALL ? `Área: ${costCenters.find((x) => x.id === centerId)?.name}` : null,
    ].filter(Boolean);
    const rows = filters.length ? [r.rows[0], r.rows[1], [`Filtros: ${filters.join(" · ")}`], ...r.rows.slice(2)] : r.rows;
    downloadCsv(`${key}-${a}-a-${b}.csv`, rows as CsvCell[][]);
  }

  return (
    <section id="relatorios" className="card-premium scroll-mt-24 space-y-4 rounded-2xl p-5">
      <div>
        <h2 className="text-base font-bold text-foreground">Relatórios gerenciais</h2>
        <p className="text-[12px] text-card-beige-muted-foreground">
          Os 12 relatórios do financeiro, com os mesmos números das telas. Escolha o período e, se quiser, uma conta, categoria ou área. Cada botão baixa uma planilha que abre no Excel.
          Para um documento em PDF, use o <Link href="/relatorios/novo" className="font-semibold text-accent hover:underline">Relatório Financeiro da Central de Relatórios</Link>.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">
          De
          <Input id="rep-from" type="date" value={from} onChange={(e) => setFrom(e.target.value || def.from)} className="mt-1" />
        </label>
        <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">
          Até
          <Input id="rep-to" type="date" value={to} onChange={(e) => setTo(e.target.value || def.to)} className="mt-1" />
        </label>
        {[
          { label: "Conta", value: accountId, set: setAccountId, options: accounts.map((x) => [x.id, x.name]) },
          { label: "Categoria", value: categoryId, set: setCategoryId, options: categories.map((x) => [x.id, x.name]) },
          { label: "Área", value: centerId, set: setCenterId, options: costCenters.map((x) => [x.id, x.name]) },
        ].map((f) => (
          <div key={f.label}>
            <p className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{f.label}</p>
            <Select value={f.value} onValueChange={(v) => f.set(String(v ?? ALL))}>
              <SelectTrigger className="mt-1 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas</SelectItem>
                {f.options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r, i) => (
          <motion.li
            key={r.key}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: i * 0.02 }}
            className="flex flex-col justify-between gap-2 rounded-xl border border-border/60 p-3 transition-all hover:-translate-y-0.5 hover:border-primary/60"
          >
            <div>
              <p className="flex items-start gap-1.5 text-sm font-bold text-foreground">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {r.title}
              </p>
              <p className="mt-0.5 text-[11px] text-card-beige-muted-foreground">{r.description}</p>
            </div>
            <button
              type="button"
              onClick={() => download(r.key)}
              className="inline-flex w-fit items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground transition-transform hover:-translate-y-0.5"
            >
              <Download className="h-3.5 w-3.5" /> Baixar planilha
            </button>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}
