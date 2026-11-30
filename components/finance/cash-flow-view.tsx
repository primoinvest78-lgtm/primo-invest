"use client";

import { ArrowDownCircle, ArrowUpCircle, Download, Landmark, Scale } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { EXPENSE, kfmt, KpiCard, NAVY, Slicer, TICK, TOOLTIP, Visual } from "@/components/finance/finance-dashboard";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { csvDate, downloadCsv, type CsvCell } from "@/lib/utils/csv";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import {
  addDays,
  addMonths,
  cashFlowRows,
  FLOW_MODE_LABEL,
  monthKey,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceEntry,
  type FinanceMovement,
  type FlowMode,
} from "@/lib/utils/finance";

type Range = "mes" | "anterior" | "proximos30" | "trimestre" | "personalizado";
const RANGE_LABEL: Record<Range, string> = {
  mes: "Este mês",
  anterior: "Mês anterior",
  proximos30: "Próximos 30 dias",
  trimestre: "Últimos 3 meses",
  personalizado: "Personalizado",
};
const ALL = "all";

/**
 * Fluxo de caixa cronológico da Primo Invest: Data · Descrição · Entrada ·
 * Saída · Saldo. Realizado (o que já mexeu), previsto (o que falta) ou os
 * dois juntos. Cada linha abre o lançamento que a explica.
 */
export function CashFlowView({
  accounts,
  categories,
  entries,
  movements,
  today,
}: {
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  today: string;
}) {
  const [mode, setMode] = useState<FlowMode>("combined");
  const [range, setRange] = useState<Range>("mes");
  const [customFrom, setCustomFrom] = useState(`${monthKey(today)}-01`);
  const [customTo, setCustomTo] = useState(today);
  const [accountId, setAccountId] = useState<string>(ALL);
  const [category, setCategory] = useState<string>(ALL);

  const { from, to } = useMemo(() => {
    const first = `${monthKey(today)}-01`;
    switch (range) {
      case "anterior": {
        const f = addMonths(first, -1);
        return { from: f, to: addDays(first, -1) };
      }
      case "proximos30":
        return { from: today, to: addDays(today, 30) };
      case "trimestre":
        return { from: addMonths(first, -2), to: today };
      case "personalizado":
        return customFrom <= customTo ? { from: customFrom, to: customTo } : { from: customTo, to: customFrom };
      default:
        return { from: first, to: addDays(addMonths(first, 1), -1) };
    }
  }, [range, today, customFrom, customTo]);

  const flow = useMemo(
    () =>
      cashFlowRows({
        accounts,
        entries,
        movements,
        from,
        to,
        today,
        mode,
        accountId: accountId === ALL ? null : accountId,
        category: category === ALL ? null : category,
      }),
    [accounts, entries, movements, from, to, today, mode, accountId, category],
  );

  // Gráfico: saldo no fim de cada dia que teve movimento.
  const chart = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const r of flow.rows) byDay.set(r.date, r.balance);
    return [{ label: "Início", saldo: flow.opening }, ...[...byDay.entries()].map(([d, v]) => ({ label: formatDate(d).slice(0, 5), saldo: v }))];
  }, [flow]);

  const futureOnlyRealized = mode === "realized" && from > today;
  const pastOnlyPlanned = mode === "planned" && to < today;

  function exportCsv() {
    const rows: CsvCell[][] = [
      [`Fluxo de caixa — ${FLOW_MODE_LABEL[mode]} — ${formatDate(from)} a ${formatDate(to)}`],
      [],
      ["Data", "Descrição", "Detalhe", "Situação", "Entrada", "Saída", "Saldo"],
      ["", category === ALL ? "Saldo inicial" : "Início (só a categoria)", "", "", "", "", flow.opening],
      ...flow.rows.map((r) => [
        csvDate(r.date),
        r.description,
        r.detail,
        r.nature === "planned" ? "Previsto" : r.nature === "transfer" ? "Transferência" : r.nature === "opening" ? "Saldo inicial" : "Realizado",
        r.inflow || "",
        r.outflow || "",
        r.balance,
      ]),
    ];
    downloadCsv(`fluxo-de-caixa-${from}-a-${to}.csv`, rows);
  }

  return (
    <div className="space-y-5">
      <section className="block-navy-3d grid grid-cols-1 gap-4 rounded-2xl p-4 md:grid-cols-2 md:p-5 xl:grid-cols-[1.4fr_1fr_1fr]">
        <Slicer label="Período" value={range} options={(Object.keys(RANGE_LABEL) as Range[]).map((r) => ({ value: r, label: RANGE_LABEL[r] }))} onChange={setRange} />
        <Slicer label="Mostrar" value={mode} options={(Object.keys(FLOW_MODE_LABEL) as FlowMode[]).map((m) => ({ value: m, label: FLOW_MODE_LABEL[m] }))} onChange={setMode} />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">Conta</p>
            <Select value={accountId} onValueChange={(v) => setAccountId(String(v ?? ALL))}>
              <SelectTrigger className="w-full bg-white/95 text-foreground" aria-label="Conta"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas</SelectItem>
                {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">Categoria</p>
            <Select value={category} onValueChange={(v) => setCategory(String(v ?? ALL))}>
              <SelectTrigger className="w-full bg-white/95 text-foreground" aria-label="Categoria"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas</SelectItem>
                {categories.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        {range === "personalizado" ? (
          <div className="grid grid-cols-2 gap-2 md:col-span-2 xl:col-span-3 xl:max-w-md">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">De</p>
              <Input id="flow-from" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="bg-white/95 text-foreground" />
            </div>
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">Até</p>
              <Input id="flow-to" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="bg-white/95 text-foreground" />
            </div>
          </div>
        ) : null}
      </section>

      <p className="px-1 text-[12px] text-card-beige-muted-foreground">
        {formatDate(from)} a {formatDate(to)} ·{" "}
        {mode === "realized"
          ? "Só o dinheiro que já entrou ou saiu das contas."
          : mode === "planned"
            ? "Parte do saldo de hoje e soma o que ainda falta pagar e receber (os vencidos entram hoje)."
            : "Realizado até hoje e, depois, o que ainda falta pagar e receber."}{" "}
        Transferências entre contas só aparecem quando uma conta é escolhida — no total elas se anulam.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard index={0} label={category === ALL ? "Saldo no início" : "Início (categoria)"} value={flow.opening} icon={Landmark} href="/financeiro/contas" />
        <KpiCard index={1} label="Entradas" value={flow.inflow} icon={ArrowUpCircle} tone="income" href="/financeiro/receitas" />
        <KpiCard index={2} label="Saídas" value={flow.outflow} icon={ArrowDownCircle} tone="expense" href="/financeiro/despesas" />
        <KpiCard index={3} label="Saldo no fim" value={flow.closing} icon={Scale} tone={flow.closing >= 0 ? "income" : "expense"} />
      </div>

      <Visual index={0} title="Evolução do saldo" subtitle="Saldo no fim de cada dia com movimento">
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{ left: 0, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="flowBal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={NAVY} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={NAVY} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
              <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
              <Tooltip contentStyle={TOOLTIP} formatter={(v) => [formatCurrencyBRL(Number(v)), "Saldo"]} />
              <ReferenceLine y={0} stroke={EXPENSE} strokeDasharray="4 4" />
              <Area type="stepAfter" dataKey="saldo" stroke={NAVY} strokeWidth={2.5} fill="url(#flowBal)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Visual>

      <Visual index={1} title="Entradas, saídas e saldo, dia a dia" subtitle="Clique numa linha para abrir o lançamento">
        <div className="mb-3 flex justify-end">
          <Button size="sm" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> Baixar planilha</Button>
        </div>
        {futureOnlyRealized || pastOnlyPlanned ? (
          <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">
            {futureOnlyRealized ? "Esse período ainda não aconteceu: escolha “Previsto” ou “Realizado + previsto”." : "Esse período já passou: escolha “Realizado”."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                  <th className="py-2 pr-3">Data</th>
                  <th className="py-2 pr-3">Descrição</th>
                  <th className="py-2 pr-3 text-right">Entrada</th>
                  <th className="py-2 pr-3 text-right">Saída</th>
                  <th className="py-2 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/60 bg-muted/30">
                  <td className="py-2 pr-3 tabular-nums text-card-beige-muted-foreground">{formatDate(mode === "planned" && from < today ? today : from)}</td>
                  <td className="py-2 pr-3 font-semibold">{category === ALL ? (mode === "planned" ? "Saldo de hoje" : "Saldo inicial") : "Início (só a categoria)"}</td>
                  <td className="py-2 pr-3 text-right">—</td>
                  <td className="py-2 pr-3 text-right">—</td>
                  <td className="py-2 text-right font-bold tabular-nums">{formatCurrencyBRL(flow.opening)}</td>
                </tr>
                {flow.rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-body-sm text-card-beige-muted-foreground">
                      Nenhuma movimentação neste período. Cadastre lançamentos em <Link href="/financeiro/receitas" className="font-semibold text-accent hover:underline">Receitas</Link> e{" "}
                      <Link href="/financeiro/despesas" className="font-semibold text-accent hover:underline">Despesas</Link>.
                    </td>
                  </tr>
                ) : (
                  flow.rows.map((r) => {
                    const href = r.entryId ? `/financeiro/lancamentos?id=${r.entryId}` : r.nature === "transfer" || r.nature === "opening" ? "/financeiro/contas" : null;
                    const planned = r.nature === "planned";
                    return (
                      <tr key={r.key} className={`border-b border-border/60 transition-colors hover:bg-primary/5 ${planned ? "italic" : ""}`}>
                        <td className="py-2 pr-3 tabular-nums text-card-beige-muted-foreground">{formatDate(r.date)}</td>
                        <td className="py-2 pr-3">
                          {href ? (
                            <Link href={href} className="block font-semibold text-foreground hover:text-accent hover:underline">{r.description}</Link>
                          ) : (
                            <span className="block font-semibold text-foreground">{r.description}</span>
                          )}
                          <span className="block text-[11px] not-italic text-card-beige-muted-foreground">
                            {planned ? <span className={`mr-1 rounded-full px-1.5 py-px text-[10px] font-bold ${r.overdue ? "bg-destructive/15 text-destructive" : "bg-info/15 text-foreground"}`}>{r.overdue ? "Vencido" : "Previsto"}</span> : null}
                            {r.detail}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums text-success">{r.inflow ? formatCurrencyBRL(r.inflow) : ""}</td>
                        <td className="py-2 pr-3 text-right tabular-nums text-destructive">{r.outflow ? formatCurrencyBRL(r.outflow) : ""}</td>
                        <td className={`py-2 text-right font-semibold tabular-nums ${r.balance < 0 ? "text-destructive" : "text-foreground"}`}>{formatCurrencyBRL(r.balance)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </Visual>
    </div>
  );
}
