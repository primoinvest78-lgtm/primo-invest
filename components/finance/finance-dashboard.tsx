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
  byCategory,
  dueWithin,
  isOverdue,
  KIND_LABEL,
  lastMonths,
  monthKey,
  monthlySeries,
  natureSeries,
  byNature,
  periodTotals,
  projection,
  remaining,
  totalBalance,
  variation,
  type FinanceAccount,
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

type Period = "mes" | "3m" | "12m" | "ano";
const PERIOD_LABEL: Record<Period, string> = { mes: "Este mês", "3m": "Últimos 3 meses", "12m": "Últimos 12 meses", ano: "Este ano" };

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

export function KpiCard({ label, value, delta, deltaGoodWhenUp = true, icon: Icon, tone, index, sub, href }: {
  label: string;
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
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-card-beige-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 shrink-0 text-primary" />
      </div>
      <p className={`mt-2 text-[22px] font-bold tabular-nums leading-tight ${color}`}>
        <AnimatedNumber value={formatCurrencyBRL(value)} />
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
        {delta !== undefined ? (
          delta === null ? (
            <span className="text-card-beige-muted-foreground">sem base anterior</span>
          ) : (
            <span className={good ? "font-semibold text-success" : "font-semibold text-destructive"}>
              {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toLocaleString("pt-BR")}% vs. período anterior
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
  entries,
  movements,
  today,
}: {
  accounts: FinanceAccount[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  today: string;
}) {
  const [period, setPeriod] = useState<Period>("12m");
  const [accountId, setAccountId] = useState<string>("all");
  const [kind, setKind] = useState<"all" | FinanceKind>("all");
  const [month, setMonth] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);

  const { from, to, months, prevFrom, prevTo } = useMemo(() => {
    const n = period === "mes" ? 1 : period === "3m" ? 3 : period === "12m" ? 12 : Number(today.slice(5, 7));
    const ms = lastMonths(today, n);
    const f = `${ms[0]}-01`;
    const t = today;
    const pms = lastMonths(addDays(f, -1), n);
    return { from: f, to: t, months: ms, prevFrom: `${pms[0]}-01`, prevTo: addDays(f, -1) };
  }, [period, today]);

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
  const otherNature = natures.filter((n) => n.nature !== "fixed" && n.nature !== "variable").reduce((s, n) => s + n.total, 0);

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
        <KpiCard index={0} label="Saldo em conta hoje" value={balance} icon={Landmark} sub={`${scopeAccounts.filter((a) => a.isActive).length} conta(s)`} href="/financeiro/contas" />
        <KpiCard index={1} label="Entradas no período" value={cur.income} delta={month || category ? undefined : variation(cur.income, prev.income)} icon={ArrowUpCircle} tone="income" href="/financeiro/receitas?situacao=settled" />
        <KpiCard index={2} label="Saídas no período" value={cur.expense} delta={month || category ? undefined : variation(cur.expense, prev.expense)} deltaGoodWhenUp={false} icon={ArrowDownCircle} tone="expense" href="/financeiro/despesas?situacao=settled" />
        <KpiCard index={3} label="Resultado do período" value={cur.result} delta={month || category ? undefined : variation(cur.result, prev.result)} icon={Scale} tone={cur.result >= 0 ? "income" : "expense"} href="/financeiro/resultado" />
        <KpiCard index={4} label="A pagar em 7 dias" value={due7} icon={CalendarClock} tone="warning" sub={overduePay ? `${formatCurrencyBRL(overduePay)} atrasado` : "nada atrasado"} href="/financeiro/contas-a-pagar?situacao=7d" />
        <KpiCard index={5} label="A receber atrasado" value={overdueRec} icon={TriangleAlert} tone={overdueRec ? "expense" : undefined} href="/financeiro/contas-a-receber?situacao=overdue" />
        <KpiCard index={6} label="Despesas fixas (custos fixos)" value={fixedTotal} delta={month || category ? undefined : variation(fixedTotal, prevFixed)} deltaGoodWhenUp={false} icon={Lock} tone="expense" sub="existem todo mês" href="/financeiro/despesas?natureza=fixed&situacao=settled" />
        <KpiCard index={7} label="Despesas variáveis (custos variáveis)" value={variableTotal} delta={month || category ? undefined : variation(variableTotal, prevVariable)} deltaGoodWhenUp={false} icon={Shuffle} tone="expense" sub={otherNature ? `+ ${formatCurrencyBRL(otherNature)} extraordinários/bens/sem tipo` : "acompanham o movimento"} href="/financeiro/despesas?natureza=variable&situacao=settled" />
      </div>

      {/* Custos fixos × variáveis (pedido do item 3.5) */}
      <Visual index={0} title="Custos fixos × custos variáveis — mês a mês" subtitle="Despesas pagas, separadas pelo tipo · fixas existem todo mês; variáveis acompanham o movimento" href="/financeiro/despesas?situacao=settled" hrefLabel="Despesas →">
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

      {/* Visuais */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Visual index={0} className="xl:col-span-2" title="Entradas × Saídas por mês" subtitle="Realizado (pagamentos e recebimentos) · linha = resultado · clique num mês para filtrar" href="/financeiro/fluxo-de-caixa" hrefLabel="Fluxo de caixa →">
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ left: 0, right: 8, top: 8 }} onClick={(s) => { const k = (s as { activePayload?: { payload: { key: string } }[] })?.activePayload?.[0]?.payload.key; if (k) setMonth(month === k ? null : k); }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "income" ? "Entradas" : n === "expense" ? "Saídas" : "Resultado"]} />
                <Legend formatter={(v) => (v === "income" ? "Entradas" : v === "expense" ? "Saídas" : "Resultado")} wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Bar dataKey="income" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={26} cursor="pointer">
                  {series.map((s) => <Cell key={s.key} fillOpacity={!month || month === s.key ? 1 : 0.3} />)}
                </Bar>
                <Bar dataKey="expense" fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={26} cursor="pointer">
                  {series.map((s) => <Cell key={s.key} fillOpacity={!month || month === s.key ? 1 : 0.3} />)}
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
