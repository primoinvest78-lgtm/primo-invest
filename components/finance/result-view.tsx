"use client";

import { ArrowDownCircle, ArrowUpCircle, Download, Landmark, Percent, Scale } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { csvDate, downloadCsv, type CsvCell } from "@/lib/utils/csv";
import { formatCurrencyBRL } from "@/lib/utils/format";
import {
  BASIS_LABEL,
  cashFlow,
  KIND_LABEL,
  monthLabel,
  resultStatement,
  settledWithoutAccount,
  STATUS_LABEL,
  yearMonths,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceEntry,
  type ResultBasis,
  type ResultRow,
} from "@/lib/utils/finance";

import { EXPENSE, INCOME, KpiCard, kfmt, NAVY, Slicer, TICK, TOOLTIP, Visual } from "./finance-dashboard";

function money(v: number): string {
  return v === 0 ? "—" : formatCurrencyBRL(v);
}

function pct(v: number | null): string {
  return v === null ? "—" : `${v.toLocaleString("pt-BR")}%`;
}

/**
 * Resultado gerencial (DRE simplificada) e fluxo de caixa do ano, com
 * exportação em planilha para o contador (Etapa 4b). Todos os números saem
 * de lib/utils/finance.ts (testado).
 */
export function ResultView({
  accounts,
  categories,
  entries,
  today,
}: {
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  entries: FinanceEntry[];
  today: string;
}) {
  const currentYear = Number(today.slice(0, 4));
  const years = useMemo(() => {
    const set = new Set<number>([currentYear]);
    for (const e of entries) {
      set.add(Number(e.dueDate.slice(0, 4)));
      if (e.settledOn) set.add(Number(e.settledOn.slice(0, 4)));
    }
    return [...set].sort((a, b) => b - a).slice(0, 6);
  }, [entries, currentYear]);

  const [year, setYear] = useState<string>(String(currentYear));
  const [basis, setBasis] = useState<ResultBasis>("cash");

  const y = Number(year);
  const months = useMemo(() => yearMonths(y), [y]);
  const order = useMemo(() => categories.map((c) => c.name), [categories]);
  const st = useMemo(() => resultStatement(entries, months, basis, order), [entries, months, basis, order]);

  // Fluxo de caixa: só meses já começados (o futuro não tem caixa realizado).
  const flowMonths = useMemo(() => months.filter((m) => m <= today.slice(0, 7)), [months, today]);
  const flow = useMemo(() => cashFlow(accounts, entries, flowMonths), [accounts, entries, flowMonths]);
  const noAccount = settledWithoutAccount(entries, `${y}-01-01`, `${y}-12-31`);
  const showNewAccounts = flow.some((f) => f.newAccounts !== 0);

  const chart = months.map((m, i) => ({ label: monthLabel(m), income: st.totalIncome[i], expense: st.totalExpense[i], result: st.result[i] }));
  const flowChart = flow.map((f) => ({ label: f.label, income: f.income, expense: f.expense, closing: f.closing }));
  const lastClosing = flow.length ? flow[flow.length - 1].closing : 0;
  const hasValues = st.income.length + st.expense.length > 0;

  /* ---------- planilhas ---------- */
  const header = ["Linha", ...months.map(monthLabel), "Total"];
  const rowCsv = (label: string, values: number[], total: number): CsvCell[] => [label, ...values, total];

  function exportResult() {
    const rows: CsvCell[][] = [
      [`Resultado gerencial ${y} — ${BASIS_LABEL[basis]}`],
      [],
      header,
      ["RECEITAS"],
      ...st.income.map((r) => rowCsv(r.name, r.values, r.total)),
      rowCsv("Total de receitas", st.totalIncome, st.sumIncome),
      ["DESPESAS"],
      ...st.expense.map((r) => rowCsv(r.name, r.values, r.total)),
      rowCsv("Total de despesas", st.totalExpense, st.sumExpense),
      rowCsv("Resultado", st.result, st.sumResult),
      ["Margem (%)", ...st.margin.map((m) => (m === null ? "" : m)), st.sumMargin ?? ""],
    ];
    downloadCsv(`resultado-${y}-${basis === "cash" ? "pagamento" : "vencimento"}.csv`, rows);
  }

  function exportFlow() {
    const rows: CsvCell[][] = [
      [`Fluxo de caixa realizado ${y}`],
      [],
      ["Mês", "Saldo inicial", "Entradas", "Saídas", "Abertura de contas", "Saldo final"],
      ...flow.map((f) => [f.label, f.opening, f.income, f.expense, f.newAccounts, f.closing]),
    ];
    downloadCsv(`fluxo-de-caixa-${y}.csv`, rows);
  }

  function exportEntries() {
    const inYear = entries.filter((e) => e.dueDate.startsWith(year) || (e.settledOn ?? "").startsWith(year));
    const rows: CsvCell[][] = [
      ["Tipo", "Situação", "Descrição", "Categoria", "Conta", "Contraparte", "Vencimento", "Valor previsto", "Data da baixa", "Valor da baixa", "Observação", "Motivo do cancelamento"],
      ...inYear
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .map((e) => [
          KIND_LABEL[e.kind],
          STATUS_LABEL[e.status],
          e.description,
          e.categoryName,
          e.accountName ?? "",
          e.counterparty ?? "",
          csvDate(e.dueDate),
          e.amount,
          csvDate(e.settledOn),
          e.settledAmount,
          e.notes ?? "",
          e.cancelReason ?? "",
        ]),
    ];
    downloadCsv(`lancamentos-${y}.csv`, rows);
  }

  return (
    <div className="space-y-5">
      <section className="block-navy-3d grid grid-cols-1 gap-4 rounded-2xl p-4 md:grid-cols-[auto_1fr_auto] md:items-end md:p-5">
        <Slicer label="Ano" value={year} options={years.map((v) => ({ value: String(v), label: String(v) }))} onChange={setYear} />
        <Slicer label="Base do resultado" value={basis} options={(Object.keys(BASIS_LABEL) as ResultBasis[]).map((b) => ({ value: b, label: BASIS_LABEL[b] }))} onChange={setBasis} />
        <div className="min-w-0">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">Planilhas para o contador</p>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={exportResult}>
              <Download className="h-3.5 w-3.5" /> Resultado
            </Button>
            <Button size="sm" onClick={exportFlow} disabled={flow.length === 0}>
              <Download className="h-3.5 w-3.5" /> Fluxo de caixa
            </Button>
            <Button size="sm" onClick={exportEntries}>
              <Download className="h-3.5 w-3.5" /> Lançamentos
            </Button>
          </div>
        </div>
      </section>

      <p className="text-body-sm text-card-beige-muted-foreground">
        {basis === "cash"
          ? "Pelo pagamento: conta só o que foi baixado, no mês da baixa e pelo valor pago ou recebido."
          : "Pelo vencimento: conta tudo que não foi cancelado, no mês do vencimento — o que já foi baixado pelo valor da baixa e o que está em aberto pelo valor previsto. É uma aproximação gerencial; a apuração contábil oficial é do contador."}
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard index={0} label={`Receitas em ${y}`} value={st.sumIncome} icon={ArrowUpCircle} tone="income" />
        <KpiCard index={1} label={`Despesas em ${y}`} value={st.sumExpense} icon={ArrowDownCircle} tone="expense" />
        <KpiCard index={2} label="Resultado do ano" value={st.sumResult} icon={Scale} tone={st.sumResult >= 0 ? "income" : "expense"} />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.15 }}
          className="card-premium relative overflow-hidden rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5"
        >
          <span className="absolute inset-x-0 top-0 h-1 bg-primary/70" aria-hidden />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-card-beige-muted-foreground">Margem do ano</p>
            <Percent className="h-4 w-4 shrink-0 text-primary" />
          </div>
          <p className={`mt-2 text-[22px] font-bold tabular-nums leading-tight ${st.sumMargin !== null && st.sumMargin < 0 ? "text-destructive" : "text-foreground"}`}>{pct(st.sumMargin)}</p>
          <p className="mt-1 text-[11px] text-card-beige-muted-foreground">resultado ÷ receitas</p>
        </motion.div>
        <KpiCard index={4} label={flow.length ? `Caixa no fim de ${flow[flow.length - 1].label}` : "Caixa"} value={lastClosing} icon={Landmark} sub="todas as contas" />
      </div>

      {!hasValues ? (
        <section className="card-premium rounded-2xl p-6 text-center">
          <p className="text-body font-semibold text-foreground">Nenhum valor em {y} nesta base.</p>
          <p className="mt-1 text-body-sm text-card-beige-muted-foreground">
            O resultado aparece conforme os <Link href="/financeiro/lancamentos" className="font-semibold text-accent hover:underline">lançamentos</Link> são cadastrados e baixados.
          </p>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Visual index={0} title="Receitas × Despesas × Resultado" subtitle={`${y} · ${BASIS_LABEL[basis]}`}>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chart} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "income" ? "Receitas" : n === "expense" ? "Despesas" : "Resultado"]} />
                <Legend formatter={(v) => (v === "income" ? "Receitas" : v === "expense" ? "Despesas" : "Resultado")} wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Bar dataKey="income" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="expense" fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Line type="monotone" dataKey="result" stroke={NAVY} strokeWidth={2.5} dot={{ r: 3, fill: NAVY }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Visual>
        <Visual index={1} title="Fluxo de caixa realizado" subtitle="Barras = entradas e saídas nas contas · linha = saldo no fim do mês">
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={flowChart} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "income" ? "Entradas" : n === "expense" ? "Saídas" : "Saldo final"]} />
                <Legend formatter={(v) => (v === "income" ? "Entradas" : v === "expense" ? "Saídas" : "Saldo final")} wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Bar dataKey="income" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="expense" fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Line type="monotone" dataKey="closing" stroke="#2ecc9b" strokeWidth={2.5} dot={{ r: 3, fill: "#2ecc9b" }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Visual>
      </div>

      <Visual index={2} title={`Resultado gerencial ${y}`} subtitle="Demonstrativo simplificado por categoria, mês a mês">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-xs">
            <thead>
              <tr className="border-b border-border text-[10px] font-bold uppercase tracking-[0.08em] text-card-beige-muted-foreground">
                <th className="sticky left-0 z-10 bg-card py-2 pr-3 text-left">Linha</th>
                {months.map((m) => (
                  <th key={m} className="py-2 pr-2 text-right">{monthLabel(m)}</th>
                ))}
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <GroupRow label="Receitas" span={months.length + 1} />
              {st.income.map((r) => <StatementRow key={`i-${r.name}`} row={r} />)}
              <TotalRow label="Total de receitas" values={st.totalIncome} total={st.sumIncome} tone="income" />
              <GroupRow label="Despesas" span={months.length + 1} />
              {st.expense.map((r) => <StatementRow key={`e-${r.name}`} row={r} />)}
              <TotalRow label="Total de despesas" values={st.totalExpense} total={st.sumExpense} tone="expense" />
              <TotalRow label="Resultado" values={st.result} total={st.sumResult} strong />
              <tr className="text-card-beige-muted-foreground">
                <td className="sticky left-0 z-10 bg-card py-2 pr-3 font-semibold">Margem</td>
                {st.margin.map((m, i) => (
                  <td key={i} className="py-2 pr-2 text-right tabular-nums">{pct(m)}</td>
                ))}
                <td className="py-2 text-right font-semibold tabular-nums">{pct(st.sumMargin)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Visual>

      <Visual index={3} title={`Fluxo de caixa ${y}`} subtitle="Realizado nas contas cadastradas, até o mês atual">
        {noAccount > 0 ? (
          <p className="mb-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
            {noAccount} lançamento(s) baixado(s) em {y} sem conta: entram no resultado, mas não no caixa. Para corrigir, estorne com motivo e lance de novo escolhendo a conta.
          </p>
        ) : null}
        {flow.length === 0 ? (
          <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">{y} ainda não começou.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                  <th className="py-2 pr-3">Mês</th>
                  <th className="py-2 pr-3 text-right">Saldo inicial</th>
                  <th className="py-2 pr-3 text-right">Entradas</th>
                  <th className="py-2 pr-3 text-right">Saídas</th>
                  {showNewAccounts ? <th className="py-2 pr-3 text-right">Abertura de contas</th> : null}
                  <th className="py-2 text-right">Saldo final</th>
                </tr>
              </thead>
              <tbody>
                {flow.map((f) => (
                  <tr key={f.key} className="border-b border-border/60 transition-colors hover:bg-primary/5">
                    <td className="py-2 pr-3 font-semibold text-foreground">{f.label}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatCurrencyBRL(f.opening)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-success">{money(f.income)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-destructive">{money(f.expense)}</td>
                    {showNewAccounts ? <td className="py-2 pr-3 text-right tabular-nums">{money(f.newAccounts)}</td> : null}
                    <td className={`py-2 text-right font-bold tabular-nums ${f.closing < 0 ? "text-destructive" : "text-foreground"}`}>{formatCurrencyBRL(f.closing)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Visual>
    </div>
  );
}

function GroupRow({ label, span }: { label: string; span: number }) {
  return (
    <tr className="bg-primary/5">
      <td className="sticky left-0 z-10 bg-card py-2 pr-3 text-[10px] font-bold uppercase tracking-[0.12em] text-primary">{label}</td>
      <td colSpan={span} />
    </tr>
  );
}

function StatementRow({ row }: { row: ResultRow }) {
  return (
    <tr className="border-b border-border/50 transition-colors hover:bg-primary/5">
      <td className="sticky left-0 z-10 bg-card py-1.5 pr-3 pl-3 text-foreground">{row.name}</td>
      {row.values.map((v, i) => (
        <td key={i} className="py-1.5 pr-2 text-right tabular-nums text-card-beige-muted-foreground">{money(v)}</td>
      ))}
      <td className="py-1.5 text-right font-semibold tabular-nums text-foreground">{money(row.total)}</td>
    </tr>
  );
}

function TotalRow({ label, values, total, tone, strong }: { label: string; values: number[]; total: number; tone?: "income" | "expense"; strong?: boolean }) {
  const color = (v: number) => (tone === "income" ? "text-success" : tone === "expense" ? "text-destructive" : v < 0 ? "text-destructive" : "text-foreground");
  return (
    <tr className={strong ? "border-y-2 border-primary/50 bg-primary/10" : "border-b border-border"}>
      <td className={`sticky left-0 z-10 py-2 pr-3 font-bold text-foreground ${strong ? "bg-[color-mix(in_oklab,var(--card),var(--primary)_10%)]" : "bg-card"}`}>{label}</td>
      {values.map((v, i) => (
        <td key={i} className={`py-2 pr-2 text-right font-semibold tabular-nums ${color(v)}`}>{money(v)}</td>
      ))}
      <td className={`py-2 text-right font-bold tabular-nums ${color(total)}`}>{money(total)}</td>
    </tr>
  );
}
