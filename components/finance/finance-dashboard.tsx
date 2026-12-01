"use client";

import { ArrowDownCircle, ArrowUpCircle, CalendarClock, Landmark, Lock, Scale, Shuffle, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import {
  accountBalance,
  addDays,
  addMonths,
  balanceAt,
  daysBetween,
  monthsBetween,
  byCategory,
  cashFlow,
  dueWithin,
  isOverdue,
  KIND_LABEL,
  lastMonths,
  monthKey,
  monthlySeries,
  budgetStatus,
  managementSummary,
  matchesSituation,
  natureSeries,
  byNature,
  periodTotals,
  projection,
  remaining,
  totalBalance,
  variation,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceEntry,
  type FinanceMovement,
  type FinanceKind,
} from "@/lib/utils/finance";

/* Paleta da casa (navy + verde-menta) para os visuais, no espírito Power BI. */
export const NAVY = "#101b3d";
const MINT = "var(--primary)";
export const INCOME = "#16a97d";
export const EXPENSE = "var(--destructive)";
const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-5)", "var(--warning)", "var(--success)", "var(--info)", "var(--destructive)", "var(--accent)", "var(--chart-4)"];
export const TICK = { fill: "var(--card-beige-muted-foreground)", fontSize: 11 };
export const TOOLTIP = { borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)", color: "var(--foreground)", fontSize: 12 };

const NATURE_NAME: Record<string, string> = { fixed: "Fixas", variable: "Variáveis", extraordinary: "Extraordinárias", asset: "Compra de bens", none: "Sem tipo" };

// Filtros globais do item 3.9 — atualizam todos os cartões e gráficos.
type Period = "hoje" | "semana" | "mes" | "anterior" | "3m" | "6m" | "ano" | "anoAnterior" | "personalizado";
const PERIOD_LABEL: Record<Period, string> = {
  hoje: "Hoje",
  semana: "Esta semana",
  mes: "Este mês",
  anterior: "Mês anterior",
  "3m": "Últimos 3 meses",
  "6m": "Últimos 6 meses",
  ano: "Este ano",
  anoAnterior: "Ano anterior",
  personalizado: "Período personalizado",
};
/** Como o nome do cartão termina em cada período ("Receitas do mês", "Receitas da semana"…). */
const PERIOD_SUFFIX: Record<Period, string> = {
  hoje: "de hoje",
  semana: "da semana",
  mes: "do mês",
  anterior: "do mês anterior",
  "3m": "dos últimos 3 meses",
  "6m": "dos últimos 6 meses",
  ano: "do ano",
  anoAnterior: "do ano anterior",
  personalizado: "do período",
};

function periodRange(p: Period, today: string, custom: { from: string; to: string }): { from: string; to: string } {
  const first = `${monthKey(today)}-01`;
  const year = today.slice(0, 4);
  switch (p) {
    case "hoje":
      return { from: today, to: today };
    case "semana": {
      // Semana começando na segunda-feira.
      const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
      return { from: addDays(today, -((dow + 6) % 7)), to: today };
    }
    case "anterior":
      return { from: addMonths(first, -1), to: addDays(first, -1) };
    case "3m":
      return { from: addMonths(first, -2), to: today };
    case "6m":
      return { from: addMonths(first, -5), to: today };
    case "ano":
      return { from: `${year}-01-01`, to: today };
    case "anoAnterior":
      return { from: `${Number(year) - 1}-01-01`, to: `${Number(year) - 1}-12-31` };
    case "personalizado":
      return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
    default:
      return { from: first, to: today };
  }
}

export function kfmt(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (a >= 1000) return `${Math.round(v / 1000)}k`;
  return String(Math.round(v));
}

export function Slicer<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">{label}</p>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={[
              "rounded-md border px-2.5 py-1 text-xs font-semibold transition-all duration-150",
              value === o.value
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "border-white/20 bg-white/5 text-secondary-foreground/85 hover:border-primary/60 hover:bg-white/10",
            ].join(" ")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function KpiCard({ label, value, delta, deltaGoodWhenUp = true, icon: Icon, tone, index, sub, href, explain, deltaLabel = "vs. período anterior" }: {
  label: string;
  /** Explicação curta do que o número representa (sempre visível). */
  explain?: string;
  deltaLabel?: string;
  /** Leva aos lançamentos que formam o número. */
  href?: string;
  value: number;
  delta?: number | null;
  deltaGoodWhenUp?: boolean;
  icon: LucideIcon;
  tone?: "income" | "expense" | "warning";
  index: number;
  sub?: string;
}) {
  const color = tone === "income" ? "text-success" : tone === "expense" ? "text-destructive" : tone === "warning" ? "text-warning" : "text-foreground";
  const good = delta === null || delta === undefined ? null : deltaGoodWhenUp ? delta >= 0 : delta <= 0;
  const card = (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.05 }}
      className="card-premium relative overflow-hidden rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5"
    >
      <span className="absolute inset-x-0 top-0 h-1 bg-primary/70" aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <p className="break-words text-[13px] font-bold leading-snug text-foreground">{label}</p>
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      </div>
      {explain ? <p className="mt-0.5 break-words text-[11px] leading-snug text-card-beige-muted-foreground">{explain}</p> : null}
      <p className={`mt-2 text-[22px] font-bold tabular-nums leading-tight ${color}`}>
        <AnimatedNumber value={formatCurrencyBRL(value)} />
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
        {delta !== undefined ? (
          delta === null ? (
            <span className="text-card-beige-muted-foreground">sem base anterior</span>
          ) : (
            <span className={good ? "font-semibold text-success" : "font-semibold text-destructive"}>
              {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toLocaleString("pt-BR")}% {deltaLabel}
            </span>
          )
        ) : null}
        {sub ? <span className="text-card-beige-muted-foreground">{sub}</span> : null}
        {href ? <span className="ml-auto font-semibold text-accent">Ver lançamentos →</span> : null}
      </div>
    </motion.div>
  );
  return href ? (
    <Link href={href} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={`${label}: ver lançamentos`}>
      {card}
    </Link>
  ) : (
    card
  );
}

export function Visual({ title, subtitle, children, index, className = "", href, hrefLabel = "Ver tudo →" }: { title: string; subtitle?: string; children: React.ReactNode; index: number; className?: string; href?: string; hrefLabel?: string }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 + index * 0.05 }}
      className={`card-premium min-w-0 rounded-2xl p-4 md:p-5 ${className}`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-foreground">{title}</h3>
          {subtitle ? <p className="text-[11px] text-card-beige-muted-foreground">{subtitle}</p> : null}
        </div>
        {href ? (
          <Link href={href} className="shrink-0 text-xs font-semibold text-accent hover:underline">
            {hrefLabel}
          </Link>
        ) : null}
      </div>
      {children}
    </motion.section>
  );
}

export function Empty({ text }: { text: string }) {
  return <p className="flex h-[220px] items-center justify-center text-center text-body-sm text-card-beige-muted-foreground">{text}</p>;
}

/**
 * Painel do Financeiro da Primo Invest — estilo Power BI, nas cores da casa
 * (Etapa 4). Segmentações no topo (período, conta, tipo) e filtro cruzado:
 * clicar num mês ou numa categoria filtra os outros visuais e as tabelas.
 * Todos os números saem de lib/utils/finance.ts (testado).
 */
export function FinanceDashboard({
  accounts,
  categories = [],
  entries,
  movements,
  today,
}: {
  accounts: FinanceAccount[];
  categories?: FinanceCategory[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  today: string;
}) {
  const [period, setPeriod] = useState<Period>("mes");
  const [custom, setCustom] = useState({ from: `${monthKey(today)}-01`, to: today });
  const [accountId, setAccountId] = useState<string>("all");
  const [kind, setKind] = useState<"all" | FinanceKind>("all");
  const [month, setMonth] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  // 3.2: receitas × despesas por mês, trimestre ou ano.
  const [grain, setGrain] = useState<"mes" | "trimestre" | "ano">("mes");

  const { from, to, months, prevFrom, prevTo } = useMemo(() => {
    const r = periodRange(period, today, custom);
    // Período anterior = mesmo número de dias, logo antes.
    const days = daysBetween(r.from, r.to);
    const pTo = addDays(r.from, -1);
    const pFrom = addDays(pTo, -days);
    // Gráficos mensais mostram pelo menos 6 meses, para dar contexto.
    const ms = monthsBetween(r.from, r.to);
    const chartMonths = ms.length >= 6 ? ms : lastMonths(r.to, 6);
    return { from: r.from, to: r.to, months: chartMonths, prevFrom: pFrom, prevTo: pTo };
  }, [period, today, custom]);
  const suffix = PERIOD_SUFFIX[period];

  // Previsto: lançamentos (pelo que falta). Realizado: movimentações ativas (pagamentos; transferências só no saldo).
  const base = useMemo(
    () => entries.filter((e) => e.status !== "cancelled" && (accountId === "all" || e.accountId === accountId) && (kind === "all" || e.kind === kind)),
    [entries, accountId, kind],
  );
  const baseMov = useMemo(
    () =>
      movements.filter(
        (m) => m.status === "active" && m.kind === "payment" && (accountId === "all" || m.accountId === accountId) && (kind === "all" || m.entryKind === kind),
      ),
    [movements, accountId, kind],
  );
  const filtered = useMemo(
    () =>
      base.filter((e) => {
        if (month && monthKey(e.dueDate) !== month) return false;
        if (category && e.categoryName !== category) return false;
        return true;
      }),
    [base, month, category],
  );
  const filteredMov = useMemo(
    () =>
      baseMov.filter((m) => {
        if (month && monthKey(m.movedOn) !== month) return false;
        if (category && m.categoryName !== category) return false;
        return true;
      }),
    [baseMov, month, category],
  );

  const scopeAccounts = accountId === "all" ? accounts : accounts.filter((a) => a.id === accountId);
  const balance = totalBalance(scopeAccounts, movements, today);
  const cur = periodTotals(filteredMov, month ? `${month}-01` : from, month ? `${month}-31` : to);
  const prev = periodTotals(baseMov, prevFrom, prevTo);
  const overdue = filtered.filter((e) => isOverdue(e, today));
  const overduePay = overdue.filter((e) => e.kind === "expense").reduce((s, e) => s + remaining(e), 0);
  const overdueRec = overdue.filter((e) => e.kind === "income").reduce((s, e) => s + remaining(e), 0);
  const due7 = dueWithin(filtered, today, 7, "expense").reduce((s, e) => s + remaining(e), 0);

  const series = monthlySeries(
    category ? base.filter((e) => e.categoryName === category) : base,
    category ? baseMov.filter((m) => m.categoryName === category) : baseMov,
    months,
  );
  const grainSeries = useMemo(() => {
    if (grain === "mes") return series.map((p) => ({ key: p.key, label: p.label, income: p.income, expense: p.expense, result: p.result }));
    const ms = lastMonths(today, grain === "trimestre" ? 24 : 36);
    const raw = monthlySeries(category ? base.filter((e) => e.categoryName === category) : base, category ? baseMov.filter((m) => m.categoryName === category) : baseMov, ms);
    const groups = new Map<string, { key: string; label: string; income: number; expense: number; result: number }>();
    for (const p of raw) {
      const [y, m] = p.key.split("-");
      const key = grain === "trimestre" ? `${y}-T${Math.floor((Number(m) - 1) / 3) + 1}` : y;
      const label = grain === "trimestre" ? `${key.split("-")[1]}/${y.slice(2)}` : y;
      const g = groups.get(key) ?? { key, label, income: 0, expense: 0, result: 0 };
      g.income += p.income;
      g.expense += p.expense;
      g.result += p.result;
      groups.set(key, g);
    }
    return [...groups.values()].map((g) => ({ ...g, income: Math.round(g.income * 100) / 100, expense: Math.round(g.expense * 100) / 100, result: Math.round(g.result * 100) / 100 }));
  }, [grain, series, today, base, baseMov, category]);
  // 3.3: evolução do saldo (dinheiro nas contas) no fim de cada mês.
  const balanceEvolution = cashFlow(scopeAccounts, movements, lastMonths(today, 12)).map((f) => ({ label: f.label, saldo: f.closing }));
  const categoryId = category ? (categories.find((c) => c.name === category)?.id ?? null) : null;
  const cumulative = series.map((p, i) => ({
    label: p.label,
    key: p.key,
    resultado: series.slice(0, i + 1).reduce((sum, q) => sum + q.result, 0),
  }));
  const inPeriodMov = filteredMov.filter((m) => m.movedOn >= from && m.movedOn <= to);
  const expenseCats = byCategory(inPeriodMov, "expense");
  const incomeCats = byCategory(inPeriodMov, "income");
  const planVsReal = series.map((p) => ({ label: p.label, key: p.key, previsto: p.plannedIncome - p.plannedExpense, realizado: p.result }));
  const balances = scopeAccounts
    .filter((a) => a.isActive)
    .map((a) => ({ name: a.name, total: accountBalance(a, movements, today) }))
    .sort((a, b) => b.total - a.total);
  const proj = projection(scopeAccounts, base, movements, today, 13);
  const upcoming = dueWithin(filtered, today, 30).slice(0, 8);
  const biggest = [...inPeriodMov].sort((a, b) => b.amount - a.amount).slice(0, 8);
  const natures = byNature(inPeriodMov);
  const fixedTotal = natures.find((n) => n.nature === "fixed")?.total ?? 0;
  const variableTotal = natures.find((n) => n.nature === "variable")?.total ?? 0;
  const prevNatures = byNature(baseMov.filter((m) => m.movedOn >= prevFrom && m.movedOn <= prevTo));
  const prevFixed = prevNatures.find((n) => n.nature === "fixed")?.total ?? 0;
  const prevVariable = prevNatures.find((n) => n.nature === "variable")?.total ?? 0;
  const natureByMonth = natureSeries(category ? baseMov.filter((m) => m.categoryName === category) : baseMov, months);

  // Item 3.1 — os 8 indicadores principais.
  const assetTotal = natures.find((n) => n.nature === "asset")?.total ?? 0;
  const prevAsset = prevNatures.find((n) => n.nature === "asset")?.total ?? 0;
  const operational = cur.income - (cur.expense - assetTotal);
  const prevOperational = prev.income - (prev.expense - prevAsset);
  const balanceAtStart = accountId === "all" ? balanceAt(accounts, movements, addDays(from, -1)) : balanceAt(scopeAccounts, movements, addDays(from, -1));
  const openPay = filtered.filter((e) => e.kind === "expense" && e.status === "planned");
  const openRec = filtered.filter((e) => e.kind === "income" && e.status === "planned");
  const sumLeft = (list: FinanceEntry[]) => list.reduce((acc, e) => acc + remaining(e), 0);
  const toPay = sumLeft(openPay);
  const totalExpenseForShare = inPeriodMov.filter((m) => m.entryKind === "expense").reduce((acc, m) => acc + m.amount, 0);
  const toReceive = sumLeft(openRec);

  // 3.6 orçamento · 3.7 vencimentos · 15 resumo gerencial
  const budgets = budgetStatus({ categories, movements: baseMov, from, to, today });
  const bucket = (kind: "income" | "expense", sit: "overdue" | "today" | "7d" | "30d") => {
    const list = filtered.filter((e) => e.kind === kind && matchesSituation(e, sit, today));
    return { count: list.length, total: sumLeft(list) };
  };
  const dueBuckets = [
    { key: "overdue", label: "Contas vencidas", ...bucket("expense", "overdue"), href: "/financeiro/contas-a-pagar?situacao=overdue", danger: true },
    { key: "today", label: "Vencem hoje", ...bucket("expense", "today"), href: "/financeiro/contas-a-pagar?situacao=today", danger: false },
    { key: "7d", label: "Vencem nos próximos 7 dias", ...bucket("expense", "7d"), href: "/financeiro/contas-a-pagar?situacao=7d", danger: false },
    { key: "30d", label: "Vencem nos próximos 30 dias", ...bucket("expense", "30d"), href: "/financeiro/contas-a-pagar?situacao=30d", danger: false },
    { key: "rec", label: "A receber em atraso", ...bucket("income", "overdue"), href: "/financeiro/contas-a-receber?situacao=overdue", danger: true },
  ];
  const summary = managementSummary({ movements: baseMov, entries: base, accounts: scopeAccounts, from, to, prevFrom, prevTo, today, budgets });

  const hasData = entries.length > 0;

  return (
    <div className="space-y-5">
      {/* Segmentações (slicers) */}
      <section className="block-navy-3d grid grid-cols-1 gap-4 rounded-2xl p-4 md:grid-cols-3 md:p-5">
        <Slicer
          label="Período"
          value={period}
          options={(Object.keys(PERIOD_LABEL) as Period[]).map((p) => ({ value: p, label: PERIOD_LABEL[p] }))}
          onChange={(v) => {
            setPeriod(v);
            setMonth(null);
          }}
        />
        {period === "personalizado" ? (
          <div className="grid grid-cols-2 gap-2 md:col-span-3 md:max-w-md">
            <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">
              De
              <input
                id="fin-dash-from"
                type="date"
                value={custom.from}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value || c.from }))}
                className="mt-1 block h-9 w-full rounded-lg border border-white/20 bg-white/95 px-2 text-sm text-foreground"
              />
            </label>
            <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">
              Até
              <input
                id="fin-dash-to"
                type="date"
                value={custom.to}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value || c.to }))}
                className="mt-1 block h-9 w-full rounded-lg border border-white/20 bg-white/95 px-2 text-sm text-foreground"
              />
            </label>
          </div>
        ) : null}
        <Slicer
          label="Conta"
          value={accountId}
          options={[{ value: "all", label: "Todas" }, ...accounts.filter((a) => a.isActive).map((a) => ({ value: a.id, label: a.name }))]}
          onChange={setAccountId}
        />
        <Slicer
          label="Tipo"
          value={kind}
          options={[
            { value: "all", label: "Tudo" },
            { value: "income", label: "Receitas" },
            { value: "expense", label: "Despesas" },
          ]}
          onChange={(v) => setKind(v as "all" | FinanceKind)}
        />
      </section>

      {month || category ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-card-beige-muted-foreground">Filtro cruzado:</span>
          {month ? (
            <button type="button" onClick={() => setMonth(null)} className="inline-flex items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-2.5 py-1 font-semibold text-foreground">
              Mês {series.find((s) => s.key === month)?.label ?? month} <X className="h-3 w-3" />
            </button>
          ) : null}
          {category ? (
            <button type="button" onClick={() => setCategory(null)} className="inline-flex items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-2.5 py-1 font-semibold text-foreground">
              {category} <X className="h-3 w-3" />
            </button>
          ) : null}
          {category ? (
            <Link
              href={categoryId ? `/financeiro/lancamentos?situacao=settled&categoria=${categoryId}` : "/financeiro/lancamentos?situacao=settled"}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 font-bold text-primary-foreground"
            >
              Ver os lançamentos de {category} →
            </Link>
          ) : null}
          <button type="button" onClick={() => { setMonth(null); setCategory(null); }} className="font-semibold text-accent hover:underline">
            Limpar
          </button>
        </div>
      ) : null}

      {!hasData ? (
        <section className="card-premium rounded-2xl p-6 text-center">
          <p className="text-body font-semibold text-foreground">O painel aparece assim que houver lançamentos.</p>
          <p className="mt-1 text-body-sm text-card-beige-muted-foreground">
            Comece cadastrando uma <Link href="/financeiro/contas" className="font-semibold text-accent hover:underline">conta</Link> (banco ou caixa, com o saldo inicial) e depois as{" "}
            <Link href="/financeiro/receitas" className="font-semibold text-accent hover:underline">receitas</Link> e{" "}
            <Link href="/financeiro/despesas" className="font-semibold text-accent hover:underline">despesas</Link>. Para ver tudo funcionando antes, use “Carregar exemplos” acima.
          </p>
        </section>
      ) : null}

      {/* Cartões */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          index={0}
          label="Saldo disponível"
          explain="Dinheiro efetivamente disponível hoje nas contas e caixas cadastrados."
          value={balance}
          delta={month || category ? undefined : variation(balance, balanceAtStart)}
          deltaLabel="vs. início do período"
          icon={Landmark}
          sub={`${scopeAccounts.filter((a) => a.isActive).length} conta(s)`}
          href="/financeiro/contas"
        />
        <KpiCard
          index={1}
          label={`Receitas ${suffix}`}
          explain="Total de entradas efetivamente recebidas no período."
          value={cur.income}
          delta={month || category ? undefined : variation(cur.income, prev.income)}
          icon={ArrowUpCircle}
          tone="income"
          href="/financeiro/receitas?situacao=settled"
        />
        <KpiCard
          index={2}
          label={`Despesas ${suffix}`}
          explain="Total de saídas efetivamente pagas no período."
          value={cur.expense}
          delta={month || category ? undefined : variation(cur.expense, prev.expense)}
          deltaGoodWhenUp={false}
          icon={ArrowDownCircle}
          tone="expense"
          href="/financeiro/despesas?situacao=settled"
        />
        <KpiCard
          index={3}
          label="Resultado operacional"
          explain={`Receitas menos despesas do dia a dia${assetTotal ? ` (compras de bens, ${formatCurrencyBRL(assetTotal)}, ficam de fora)` : " (compras de bens ficam de fora)"}. Não é o saldo bancário.`}
          value={operational}
          delta={month || category ? undefined : variation(operational, prevOperational)}
          icon={Scale}
          tone={operational >= 0 ? "income" : "expense"}
          sub={operational >= 0 ? "superávit" : "déficit"}
          href="/financeiro/resultado"
        />
        <KpiCard
          index={4}
          label="Contas a pagar"
          explain="Total de obrigações ainda não pagas (pelo que falta)."
          value={toPay}
          icon={CalendarClock}
          tone="warning"
          sub={`${openPay.length} em aberto${overduePay ? ` · ${formatCurrencyBRL(overduePay)} vencidas` : ""}${due7 ? ` · ${formatCurrencyBRL(due7)} em 7 dias` : ""}`}
          href="/financeiro/contas-a-pagar"
        />
        <KpiCard
          index={5}
          label="Contas a receber"
          explain="Total de valores ainda não recebidos (pelo que falta)."
          value={toReceive}
          icon={TriangleAlert}
          tone="income"
          sub={`${openRec.length} em aberto${overdueRec ? ` · ${formatCurrencyBRL(overdueRec)} em atraso` : ""}`}
          href="/financeiro/contas-a-receber"
        />
        {/* Dois cartões SEPARADOS: Custo fixo e Custo variável (são coisas diferentes). */}
        <div id="custo-fixo" className="scroll-mt-24">
          <KpiCard
            index={6}
            label="Custo fixo"
            explain={`Custos fixos pagos ${suffix} — existem todo mês, mesmo quando a empresa vende menos (aluguel, internet, sistemas, salários fixos, contabilidade…).`}
            value={fixedTotal}
            delta={month || category ? undefined : variation(fixedTotal, prevFixed)}
            deltaGoodWhenUp={false}
            icon={Lock}
            tone="expense"
            sub={totalExpenseForShare ? `${Math.round((fixedTotal / totalExpenseForShare) * 1000) / 10}% das despesas pagas` : undefined}
            href="/financeiro/custos#detalhe-custo-fixo"
          />
        </div>
        <div id="custo-variavel" className="scroll-mt-24">
          <KpiCard
            index={7}
            label="Custo variável"
            explain={`Custos variáveis pagos ${suffix} — sobem e descem com o movimento (comissões comerciais, publicidade, taxas por transação…).`}
            value={variableTotal}
            delta={month || category ? undefined : variation(variableTotal, prevVariable)}
            deltaGoodWhenUp={false}
            icon={Shuffle}
            tone="expense"
            sub={totalExpenseForShare ? `${Math.round((variableTotal / totalExpenseForShare) * 1000) / 10}% das despesas pagas` : undefined}
            href="/financeiro/custos#detalhe-custo-variavel"
          />
        </div>
      </div>

      {/* 3.8 Resultado mensal · 3.7 Painel de vencimentos · 15 Resumo gerencial */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Visual index={0} title={`Resultado ${suffix}`} subtitle="Só o que foi efetivamente recebido e pago" href="/financeiro/resultado" hrefLabel="Resultado →">
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-2"><dt>Receitas realizadas</dt><dd className="font-semibold tabular-nums text-success">{formatCurrencyBRL(cur.income)}</dd></div>
            <div className="flex justify-between gap-2"><dt>(−) Despesas realizadas</dt><dd className="font-semibold tabular-nums text-destructive">{formatCurrencyBRL(cur.expense)}</dd></div>
            {assetTotal ? (
              <div className="flex justify-between gap-2 text-[12px] text-card-beige-muted-foreground"><dt>(+) Compras de bens (fora do operacional)</dt><dd className="tabular-nums">{formatCurrencyBRL(assetTotal)}</dd></div>
            ) : null}
            <div className="flex justify-between gap-2 border-t border-border pt-1.5"><dt className="font-bold">(=) Resultado operacional</dt><dd className={`font-bold tabular-nums ${operational >= 0 ? "text-success" : "text-destructive"}`}>{formatCurrencyBRL(operational)}</dd></div>
          </dl>
          <p className={`mt-3 rounded-lg px-3 py-2 text-sm font-bold ${operational >= 0 ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}>
            {operational >= 0 ? "Superávit no período" : "Déficit no período"}
          </p>
          <p className="mt-2 text-[11px] text-card-beige-muted-foreground">Resultado não é saldo bancário: o saldo disponível hoje é {formatCurrencyBRL(balance)}.</p>
        </Visual>

        <Visual index={1} title="Painel de vencimentos" subtitle="O que ainda falta pagar e receber · clique para ver" href="/financeiro/contas-a-pagar" hrefLabel="Contas a pagar →">
          <ul className="space-y-1.5">
            {dueBuckets.map((b) => (
              <li key={b.key}>
                <Link href={b.href} className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm transition-all hover:-translate-y-0.5 hover:border-primary/60 ${b.danger && b.count ? "border-destructive/40 bg-destructive/10" : "border-border/60"}`}>
                  <span className="min-w-0">
                    <span className="block font-semibold text-foreground">{b.label}</span>
                    <span className="block text-[11px] text-card-beige-muted-foreground">{b.count} {b.count === 1 ? "lançamento" : "lançamentos"}</span>
                  </span>
                  <span className={`shrink-0 font-bold tabular-nums ${b.danger && b.count ? "text-destructive" : "text-foreground"}`}>{formatCurrencyBRL(b.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Visual>

        <Visual index={2} title="Resumo gerencial" subtitle="Montado automaticamente a partir dos lançamentos — sem inventar nada">
          {summary.length === 0 ? (
            <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">Ainda não há dados suficientes para um resumo neste período.</p>
          ) : (
            <ul className="space-y-2 text-[13px] leading-snug text-foreground">
              {summary.map((line) => (
                <li key={line} className="flex gap-2">
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${line.startsWith("Previsão") ? "bg-warning" : "bg-primary"}`} aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}
        </Visual>
      </div>

      {/* Custos fixos × variáveis (pedido do item 3.5) */}
      <Visual index={0} title="Custos fixos × custos variáveis — mês a mês" subtitle="Despesas pagas, separadas pelo tipo · fixas existem todo mês; variáveis acompanham o movimento" href="#custo-fixo" hrefLabel="↑ Cartões Custo fixo e Custo variável">
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={natureByMonth} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
              <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
              <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), NATURE_NAME[String(n)] ?? String(n)]} />
              <Legend formatter={(v) => NATURE_NAME[String(v)] ?? String(v)} wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="fixed" stackId="n" fill={NAVY} maxBarSize={34} />
              <Bar dataKey="variable" stackId="n" fill={MINT} maxBarSize={34} />
              <Bar dataKey="extraordinary" stackId="n" fill="var(--warning)" maxBarSize={34} />
              <Bar dataKey="asset" stackId="n" fill="var(--info)" maxBarSize={34} />
              <Bar dataKey="none" stackId="n" fill="var(--card-beige-muted-foreground)" fillOpacity={0.45} radius={[4, 4, 0, 0]} maxBarSize={34} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Visual>

      {/* 3.6 Orçamento previsto × realizado */}
      <Visual index={0} title="Orçamento previsto × realizado" subtitle={`Por categoria de despesa · ${suffix} · atenção a partir de 80%; acima de 100% = estourou`} href="/financeiro/orcamento" hrefLabel="Orçamento →">
        {budgets.length === 0 ? (
          <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">
            Nenhuma categoria com orçamento. Defina o <strong>Orçamento/mês</strong> das despesas em{" "}
            <Link href="/financeiro/orcamento" className="font-semibold text-accent hover:underline">Orçamento</Link>.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="w-full" style={{ height: Math.max(180, budgets.length * 44) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgets.map((b) => ({ name: b.name, orcado: b.budget, realizado: b.spent }))} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
                  <XAxis type="number" tickLine={false} axisLine={false} tick={TICK} tickFormatter={kfmt} />
                  <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={120} tick={{ ...TICK, fontSize: 12 }} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "orcado" ? "Orçado" : "Realizado"]} />
                  <Legend formatter={(v) => (v === "orcado" ? "Orçado" : "Realizado")} wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="orcado" fill="var(--chart-2)" radius={[0, 4, 4, 0]} maxBarSize={14} />
                  <Bar dataKey="realizado" radius={[0, 4, 4, 0]} maxBarSize={14}>
                    {budgets.map((b) => <Cell key={b.categoryId} fill={b.status === "estourou" ? EXPENSE : b.status === "atencao" ? "var(--warning)" : MINT} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                    <th className="py-2 pr-3">Categoria</th>
                    <th className="py-2 pr-3 text-right">Orçado</th>
                    <th className="py-2 pr-3 text-right">Realizado</th>
                    <th className="py-2 pr-3 text-right">Diferença</th>
                    <th className="py-2 text-right">Usado</th>
                  </tr>
                </thead>
                <tbody>
                  {budgets.map((b) => (
                    <tr key={b.categoryId} className={`border-b border-border/60 ${b.status === "estourou" ? "bg-destructive/10" : b.status === "atencao" ? "bg-warning/10" : ""}`}>
                      <td className="py-1.5 pr-3 font-semibold">{b.name}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{formatCurrencyBRL(b.budget)}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{formatCurrencyBRL(b.spent)}</td>
                      <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums ${b.difference < 0 ? "text-destructive" : "text-success"}`}>{formatCurrencyBRL(b.difference)}</td>
                      <td className="py-1.5 text-right tabular-nums">
                        {b.usedPct.toLocaleString("pt-BR")}%
                        {b.projected !== null ? <span className="block text-[10px] text-card-beige-muted-foreground">projeção do mês: {formatCurrencyBRL(b.projected)}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Visual>

      {/* Visuais */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Visual index={0} className="xl:col-span-2" title={`Receitas × Despesas × Resultado — por ${grain === "mes" ? "mês" : grain === "trimestre" ? "trimestre" : "ano"}`} subtitle={grain === "mes" ? "Realizado (pagamentos e recebimentos) · linha = resultado · clique num mês para filtrar" : "Realizado (pagamentos e recebimentos) · linha = resultado"} href="/financeiro/fluxo-de-caixa" hrefLabel="Fluxo de caixa →">
          <div className="mb-2 flex gap-1" role="group" aria-label="Agrupar por">
            {(["mes", "trimestre", "ano"] as const).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={grain === g}
                onClick={() => {
                  setGrain(g);
                  if (g !== "mes") setMonth(null);
                }}
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${grain === g ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/60"}`}
              >
                {g === "mes" ? "Mês" : g === "trimestre" ? "Trimestre" : "Ano"}
              </button>
            ))}
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={grainSeries} margin={{ left: 0, right: 8, top: 8 }} onClick={(s) => { if (grain !== "mes") return; const k = (s as { activePayload?: { payload: { key: string } }[] })?.activePayload?.[0]?.payload.key; if (k) setMonth(month === k ? null : k); }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "income" ? "Receitas" : n === "expense" ? "Despesas" : "Resultado"]} />
                <Legend formatter={(v) => (v === "income" ? "Receitas" : v === "expense" ? "Despesas" : "Resultado")} wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Bar dataKey="income" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={26} cursor="pointer">
                  {grainSeries.map((s) => <Cell key={s.key} fillOpacity={!month || month === s.key ? 1 : 0.3} />)}
                </Bar>
                <Bar dataKey="expense" fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={26} cursor="pointer">
                  {grainSeries.map((s) => <Cell key={s.key} fillOpacity={!month || month === s.key ? 1 : 0.3} />)}
                </Bar>
                <Line type="monotone" dataKey="result" stroke={NAVY} strokeWidth={2.5} dot={{ r: 3, fill: NAVY }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Visual>

        <Visual index={1} title="Despesas por categoria" subtitle="Realizado no período · clique para filtrar" href="/financeiro/despesas?situacao=settled">
          {expenseCats.length === 0 ? (
            <Empty text="Nenhuma despesa paga no período." />
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseCats}
                    dataKey="total"
                    nameKey="name"
                    innerRadius="55%"
                    outerRadius="85%"
                    paddingAngle={2}
                    cursor="pointer"
                    onClick={(d) => { const n = (d as { name?: string }).name ?? null; setCategory(category === n ? null : n); }}
                  >
                    {expenseCats.map((c, i) => (
                      <Cell key={c.name} fill={SERIES[i % SERIES.length]} fillOpacity={!category || category === c.name ? 1 : 0.3} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP} formatter={(v) => formatCurrencyBRL(Number(v))} />
                  <Legend layout="horizontal" verticalAlign="bottom" wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Visual>


        <Visual index={3} className="xl:col-span-3" title="Evolução do caixa" subtitle="Saldo das contas no fim de cada mês (últimos 12 meses) — mostra quando o caixa cresceu ou caiu" href="/financeiro/fluxo-de-caixa" hrefLabel="Fluxo de caixa →">
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={balanceEvolution} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={52} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v) => [formatCurrencyBRL(Number(v)), "Saldo no fim do mês"]} />
                <ReferenceLine y={0} stroke={EXPENSE} strokeDasharray="4 4" />
                <Line type="monotone" dataKey="saldo" stroke={NAVY} strokeWidth={2.5} dot={{ r: 3, fill: NAVY }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Visual>

        <Visual index={3} title="Resultado acumulado" subtitle="Soma mês a mês do resultado realizado" href="/financeiro/resultado" hrefLabel="Resultado →">
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cumulative} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="finAcc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2ecc9b" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#2ecc9b" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v) => [formatCurrencyBRL(Number(v)), "Acumulado"]} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Area type="monotone" dataKey="resultado" stroke="#2ecc9b" strokeWidth={2.5} fill="url(#finAcc)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Visual>

        <Visual index={3} title="Receitas por categoria" subtitle="Realizado no período · clique para filtrar" href="/financeiro/receitas?situacao=settled">
          {incomeCats.length === 0 ? (
            <Empty text="Nenhuma receita recebida no período." />
          ) : (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={incomeCats} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
                  <XAxis type="number" tickLine={false} axisLine={false} tick={TICK} tickFormatter={kfmt} />
                  <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={120} tick={{ ...TICK, fontSize: 12 }} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v) => [formatCurrencyBRL(Number(v)), "Recebido"]} />
                  <Bar dataKey="total" radius={[0, 6, 6, 0]} maxBarSize={22} cursor="pointer" onClick={(d) => { const n = (d as { name?: string }).name ?? null; setCategory(category === n ? null : n); }}>
                    {incomeCats.map((c) => <Cell key={c.name} fill={INCOME} fillOpacity={!category || category === c.name ? 1 : 0.3} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Visual>

        <Visual index={4} title="Previsto × Realizado" subtitle="Resultado por mês: o que ainda está em aberto × o que já foi pago e recebido" href="/financeiro/fluxo-de-caixa" hrefLabel="Fluxo de caixa →">
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={planVsReal} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "previsto" ? "Previsto (em aberto)" : "Realizado"]} />
                <Legend formatter={(v) => (v === "previsto" ? "Previsto (em aberto)" : "Realizado")} wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Bar dataKey="previsto" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={20} />
                <Bar dataKey="realizado" fill={MINT} radius={[4, 4, 0, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Visual>

        <Visual index={5} className="xl:col-span-2" title="Saldo projetado — próximas 13 semanas" subtitle="Saldo de hoje + o que falta dos lançamentos em aberto (os atrasados entram na 1ª semana)" href="/financeiro/fluxo-de-caixa" hrefLabel="Ver previsto →">
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={proj} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="finProj" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#101b3d" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#101b3d" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v) => [formatCurrencyBRL(Number(v)), "Saldo projetado"]} />
                <ReferenceLine y={0} stroke={EXPENSE} strokeDasharray="4 4" />
                <Area type="stepAfter" dataKey="balance" stroke={NAVY} strokeWidth={2.5} fill="url(#finProj)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Visual>

        <Visual index={6} title="Saldo por conta" subtitle="Hoje, contas ativas" href="/financeiro/contas" hrefLabel="Contas →">
          {balances.length === 0 ? (
            <Empty text="Nenhuma conta cadastrada." />
          ) : (
            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={balances} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
                  <XAxis type="number" tickLine={false} axisLine={false} tick={TICK} tickFormatter={kfmt} />
                  <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={110} tick={{ ...TICK, fontSize: 12 }} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v) => [formatCurrencyBRL(Number(v)), "Saldo"]} />
                  <Bar dataKey="total" radius={[0, 6, 6, 0]} maxBarSize={22}>
                    {balances.map((b) => <Cell key={b.name} fill={b.total >= 0 ? "#2ecc9b" : EXPENSE} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Visual>
      </div>

      {/* Tabelas */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Visual index={7} title="Próximos vencimentos (30 dias)" subtitle="Em aberto, pelo que falta, do mais próximo ao mais distante" href="/financeiro/contas-a-pagar?situacao=30d" hrefLabel="Contas a pagar →">
          <Table rows={upcoming.map((e) => ({ id: e.id, entryId: e.id, date: e.dueDate, kind: e.kind, text: e.description, sub: e.categoryName, value: remaining(e) }))} empty="Nada vence nos próximos 30 dias." />
        </Visual>
        <Visual index={8} title="Maiores lançamentos do período" subtitle="Pagamentos e recebimentos, do maior ao menor" href="/financeiro/lancamentos?situacao=settled">
          <Table rows={biggest.map((m) => ({ id: m.id, entryId: m.entryId, date: m.movedOn, kind: m.entryKind ?? "expense", text: m.description, sub: m.categoryName ?? "", value: m.amount }))} empty="Nenhum pagamento ou recebimento no período." />
        </Visual>
      </div>
    </div>
  );
}

function Table({ rows, empty }: { rows: { id: string; entryId: string | null; date: string; kind: FinanceKind; text: string; sub: string; value: number }[]; empty: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
            <th className="py-2 pr-3">Data</th>
            <th className="py-2 pr-3">Lançamento</th>
            <th className="py-2 pr-3">Tipo</th>
            <th className="py-2 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border/60 transition-colors hover:bg-primary/5">
              <td className="py-2 pr-3 tabular-nums text-card-beige-muted-foreground">{formatDate(r.date)}</td>
              <td className="py-2 pr-3">
                {r.entryId ? (
                  <Link href={`/financeiro/lancamentos?id=${r.entryId}`} className="block font-semibold text-foreground hover:text-accent hover:underline">{r.text}</Link>
                ) : (
                  <span className="block font-semibold text-foreground">{r.text}</span>
                )}
                <span className="block text-[11px] text-card-beige-muted-foreground">{r.sub}</span>
              </td>
              <td className="py-2 pr-3 text-xs">{KIND_LABEL[r.kind]}</td>
              <td className={`py-2 text-right font-semibold tabular-nums ${r.kind === "income" ? "text-success" : "text-destructive"}`}>
                {r.kind === "income" ? "+" : "−"} {formatCurrencyBRL(r.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
