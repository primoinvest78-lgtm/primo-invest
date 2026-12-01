"use client";

import { Hammer, Lock, PackageOpen, Shuffle } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { kfmt, KpiCard, NAVY, Slicer, TICK, TOOLTIP, Visual } from "@/components/finance/finance-dashboard";
import { formatCurrencyBRL } from "@/lib/utils/format";
import {
  addDays,
  addMonths,
  byCostCenter,
  byNature,
  costCenterSeries,
  monthLabel,
  daysBetween,
  lastMonths,
  monthKey,
  natureSeries,
  remaining,
  variation,
  type FinanceCategory,
  type FinanceCostCenter,
  type FinanceEntry,
  type FinanceMovement,
  type FinanceNature,
} from "@/lib/utils/finance";

type Period = "mes" | "anterior" | "3m" | "6m" | "ano";
const PERIOD_LABEL: Record<Period, string> = { mes: "Este mês", anterior: "Mês anterior", "3m": "Últimos 3 meses", "6m": "Últimos 6 meses", ano: "Este ano" };

/** Os exemplos do pedido (item 5.1), para orientar a classificação. */
const GUIDE: { nature: FinanceNature; title: string; text: string; examples: string[] }[] = [
  {
    nature: "fixed",
    title: "Custos fixos",
    text: "Despesas recorrentes que normalmente existem mesmo quando a empresa vende menos.",
    examples: ["Aluguel", "Internet", "Telefonia", "Sistemas e softwares", "Hospedagem e infraestrutura digital", "Salários e remunerações fixas", "Contabilidade", "Serviços contratados recorrentes"],
  },
  {
    nature: "variable",
    title: "Custos variáveis",
    text: "Despesas que variam conforme o volume de atividade da empresa.",
    examples: ["Comissões comerciais", "Campanhas de publicidade", "Taxas por transação", "Serviços cobrados por utilização", "Custos de aquisição de clientes", "Despesas relacionadas a vendas"],
  },
  {
    nature: "extraordinary",
    title: "Despesas extraordinárias",
    text: "Gastos não recorrentes, fora do dia a dia.",
    examples: ["Reformas", "Gastos não recorrentes"],
  },
  {
    nature: "asset",
    title: "Compra de bens (investimento em estrutura)",
    text: "Aquisição de bens que ficam na empresa — não é despesa operacional.",
    examples: ["Compra de equipamentos", "Aquisição de mobiliário", "Investimentos em estrutura"],
  },
];

function range(p: Period, today: string): { from: string; to: string } {
  const first = `${monthKey(today)}-01`;
  switch (p) {
    case "anterior":
      return { from: addMonths(first, -1), to: addDays(first, -1) };
    case "3m":
      return { from: addMonths(first, -2), to: today };
    case "6m":
      return { from: addMonths(first, -5), to: today };
    case "ano":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    default:
      return { from: first, to: today };
  }
}

/**
 * Custos fixos e variáveis (itens 3.5 e 5.1 do pedido): totais, evolução mês
 * a mês, cada custo fixo e variável com o valor pago e o que falta pagar,
 * extraordinárias e compra de bens separadas, e as despesas operacionais por
 * área. Tudo sai das movimentações (pago) e dos lançamentos em aberto (a pagar).
 */
export function CostsView({
  categories,
  costCenters,
  entries,
  movements,
  today,
}: {
  categories: FinanceCategory[];
  costCenters: FinanceCostCenter[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  today: string;
}) {
  const [period, setPeriod] = useState<Period>("mes");
  const { from, to } = range(period, today);
  const days = daysBetween(from, to);
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -days);

  const paid = useMemo(() => movements.filter((m) => m.status === "active" && m.kind === "payment" && m.entryKind === "expense"), [movements]);
  const inPeriod = paid.filter((m) => m.movedOn >= from && m.movedOn <= to);
  const inPrev = paid.filter((m) => m.movedOn >= prevFrom && m.movedOn <= prevTo);
  const nat = byNature(inPeriod);
  const natPrev = byNature(inPrev);
  const val = (list: typeof nat, n: FinanceNature | null) => list.find((x) => x.nature === n)?.total ?? 0;
  const totalPaid = inPeriod.reduce((s, m) => s + m.amount, 0);
  const fixed = val(nat, "fixed");
  const variable = val(nat, "variable");
  const share = (v: number) => (totalPaid ? `${Math.round((v / totalPaid) * 1000) / 10}% das despesas pagas` : "sem despesas pagas no período");

  const months = lastMonths(today, 12);
  const evolution = natureSeries(paid, months).map((p) => ({ label: p.label, fixed: p.fixed, variable: p.variable, total: p.fixed + p.variable }));

  // Linhas por categoria dentro de cada tipo: pago no período + o que falta pagar (em aberto).
  const rowsFor = (n: FinanceNature) => {
    const names = new Set<string>(categories.filter((c) => c.kind === "expense" && c.isActive && c.defaultNature === n).map((c) => c.name));
    for (const m of inPeriod) if (m.nature === n && m.categoryName) names.add(m.categoryName);
    for (const e of entries) if (e.kind === "expense" && e.status === "planned" && e.nature === n) names.add(e.categoryName);
    return [...names]
      .map((name) => {
        const cat = categories.find((c) => c.name === name && c.kind === "expense");
        const paidSum = inPeriod.filter((m) => m.nature === n && m.categoryName === name).reduce((s, m) => s + m.amount, 0);
        const open = entries.filter((e) => e.kind === "expense" && e.status === "planned" && e.nature === n && e.categoryName === name);
        return { name, categoryId: cat?.id ?? null, paid: paidSum, toPay: open.reduce((s, e) => s + remaining(e), 0), openCount: open.length };
      })
      .sort((a, b) => b.paid - a.paid || b.toPay - a.toPay || a.name.localeCompare(b.name, "pt-BR"));
  };
  const areas = byCostCenter(entries, inPeriod, costCenters);
  const areaMonths = lastMonths(today, 6);
  const areaEvolution = costCenterSeries(entries, paid, costCenters, areaMonths);

  function renderTable(n: FinanceNature) {
    const rows = rowsFor(n);
    const sumPaid = rows.reduce((s, r) => s + r.paid, 0);
    const sumToPay = rows.reduce((s, r) => s + r.toPay, 0);
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
              <th className="py-2 pr-3">Custo</th>
              <th className="py-2 pr-3 text-right">Pago no período</th>
              <th className="py-2 text-right">A pagar (em aberto)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-border/60">
                <td className="py-1.5 pr-3">
                  <Link
                    href={`/financeiro/despesas?situacao=all&natureza=${n}${r.categoryId ? `&categoria=${r.categoryId}` : ""}`}
                    className="font-semibold text-foreground hover:text-accent hover:underline"
                  >
                    {r.name}
                  </Link>
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{formatCurrencyBRL(r.paid)}</td>
                <td className="py-1.5 text-right tabular-nums text-card-beige-muted-foreground">
                  {formatCurrencyBRL(r.toPay)}
                  {r.openCount ? <span className="ml-1 text-[10px]">({r.openCount})</span> : null}
                </td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className="py-2 pr-3">Total</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatCurrencyBRL(sumPaid)}</td>
              <td className="py-2 text-right tabular-nums">{formatCurrencyBRL(sumToPay)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="px-1 text-[12px] text-card-beige-muted-foreground">
        Detalhe dos cartões{" "}
        <Link href="/financeiro#custo-fixo" className="font-semibold text-accent hover:underline">“Custo fixo” ↑</Link> e{" "}
        <Link href="/financeiro#custo-variavel" className="font-semibold text-accent hover:underline">“Custo variável” ↑</Link> da Visão geral.
      </p>
      <section className="block-navy-3d rounded-2xl p-4 md:p-5">
        <Slicer label="Período" value={period} options={(Object.keys(PERIOD_LABEL) as Period[]).map((p) => ({ value: p, label: PERIOD_LABEL[p] }))} onChange={setPeriod} />
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          index={0}
          label="Custo fixo"
          explain={`Pagos no período — existem todo mês, mesmo vendendo menos. ${share(fixed)}.`}
          value={fixed}
          delta={variation(fixed, val(natPrev, "fixed"))}
          deltaGoodWhenUp={false}
          icon={Lock}
          tone="expense"
          href="/financeiro#custo-fixo"
        />
        <KpiCard
          index={1}
          label="Custo variável"
          explain={`Pagos no período — sobem e descem com o movimento. ${share(variable)}.`}
          value={variable}
          delta={variation(variable, val(natPrev, "variable"))}
          deltaGoodWhenUp={false}
          icon={Shuffle}
          tone="expense"
          href="/financeiro#custo-variavel"
        />
        <KpiCard
          index={2}
          label="Despesas extraordinárias"
          explain="Gastos não recorrentes pagos no período."
          value={val(nat, "extraordinary")}
          delta={variation(val(nat, "extraordinary"), val(natPrev, "extraordinary"))}
          deltaGoodWhenUp={false}
          icon={Hammer}
          tone="warning"
          href="/financeiro/despesas?natureza=extraordinary&situacao=settled"
        />
        <KpiCard
          index={3}
          label="Compra de bens"
          explain="Investimento em estrutura (equipamentos, mobiliário) — fora do resultado operacional."
          value={val(nat, "asset")}
          icon={PackageOpen}
          sub={val(nat, null) ? `sem tipo: ${formatCurrencyBRL(val(nat, null))} (falta classificar)` : undefined}
          href="/financeiro/despesas?natureza=asset&situacao=settled"
        />
      </div>

      <Visual index={0} title="Custos fixos × custos variáveis — evolução mês a mês" subtitle="Últimos 12 meses · despesas pagas · a linha é a soma dos dois">
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={evolution} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
              <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
              <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "fixed" ? "Custos fixos" : n === "variable" ? "Custos variáveis" : "Fixos + variáveis"]} />
              <Legend formatter={(v) => (v === "fixed" ? "Custos fixos" : v === "variable" ? "Custos variáveis" : "Fixos + variáveis")} wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="fixed" fill={NAVY} radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="variable" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Line type="monotone" dataKey="total" stroke="var(--warning)" strokeWidth={2} dot={{ r: 2 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Visual>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div id="detalhe-custo-fixo" className="min-w-0 scroll-mt-24">
        <Visual index={1} title="Custos fixos" subtitle="Cada custo fixo: pago no período e o que ainda falta pagar · clique para ver os lançamentos" href="/financeiro#custo-fixo" hrefLabel="↑ Cartão Custo fixo">
          {renderTable("fixed")}
        </Visual>
        </div>
        <div id="detalhe-custo-variavel" className="min-w-0 scroll-mt-24">
        <Visual index={2} title="Custos variáveis" subtitle="Cada custo variável: pago no período e o que ainda falta pagar · clique para ver os lançamentos" href="/financeiro#custo-variavel" hrefLabel="↑ Cartão Custo variável">
          {renderTable("variable")}
        </Visual>
        </div>
        <Visual index={3} title="Despesas extraordinárias" subtitle="Separadas das despesas do dia a dia" href="/financeiro/despesas?natureza=extraordinary&situacao=all" hrefLabel="Ver todas →">
          {renderTable("extraordinary")}
        </Visual>
        <Visual index={4} title="Compra de bens (investimento em estrutura)" subtitle="Não entra no resultado operacional" href="/financeiro/despesas?natureza=asset&situacao=all" hrefLabel="Ver todas →">
          {renderTable("asset")}
        </Visual>
      </div>

      <Visual index={5} title="Despesas operacionais por área" subtitle="Quanto cada área da empresa gastou no período (despesas pagas, pela divisão de cada lançamento)" href="/financeiro/categorias" hrefLabel="Áreas →">
        {areas.length === 0 ? (
          <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">Nenhuma despesa paga no período.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {areas.map((a) => (
              <li key={a.name}>
                <Link
                  href={a.costCenterId ? `/financeiro/despesas?situacao=settled&area=${a.costCenterId}` : "/financeiro/despesas?situacao=settled&area=sem"}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm transition-all hover:-translate-y-0.5 hover:border-primary/60 ${a.costCenterId ? "border-border/60" : "border-warning/60 bg-warning/10"}`}
                >
                  <span className="font-semibold">{a.name}</span>
                  <span className="tabular-nums">{formatCurrencyBRL(a.total)} · {a.share.toLocaleString("pt-BR")}%</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Visual>

      <Visual index={6} title="Evolução das despesas por área — mês a mês" subtitle="Últimos 6 meses · despesas pagas, pela divisão de cada lançamento · compare as áreas" href="/financeiro/orcamento" hrefLabel="Orçamento por área →">
        {areaEvolution.length === 0 ? (
          <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">Nenhuma despesa paga nos últimos 6 meses.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                  <th className="py-2 pr-3">Área</th>
                  {areaMonths.map((m) => <th key={m} className="py-2 pr-3 text-right">{monthLabel(m)}</th>)}
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {areaEvolution.map((r) => {
                  const max = Math.max(...r.values, 1);
                  return (
                    <tr key={r.name} className="border-b border-border/60">
                      <td className="py-1.5 pr-3 font-semibold">{r.name}</td>
                      {r.values.map((v, i) => (
                        <td key={i} className="py-1.5 pr-3 text-right tabular-nums">
                          <span className="block">{v ? formatCurrencyBRL(v) : "—"}</span>
                          <span className="ml-auto mt-0.5 block h-1 rounded-full bg-primary/70" style={{ width: `${Math.round((v / max) * 100)}%` }} aria-hidden />
                        </td>
                      ))}
                      <td className="py-1.5 text-right font-bold tabular-nums">{formatCurrencyBRL(r.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Visual>

      <section className="card-premium rounded-2xl p-5">
        <h3 className="text-sm font-bold text-foreground">Como cada despesa é classificada</h3>
        <p className="text-[12px] text-card-beige-muted-foreground">
          O tipo é escolhido no cadastro da despesa (campo <strong>Tipo da despesa</strong>) e já vem sugerido pela categoria. As categorias abaixo existem prontas — clique para ver os lançamentos.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {GUIDE.map((g, i) => (
            <motion.div key={g.nature} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: i * 0.04 }} className="rounded-xl border border-border/60 p-3">
              <p className="font-bold text-foreground">{g.title}</p>
              <p className="text-[12px] text-card-beige-muted-foreground">{g.text}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {g.examples.map((ex) => {
                  const cat = categories.find((c) => c.kind === "expense" && c.name.toLowerCase() === ex.toLowerCase());
                  return (
                    <Link
                      key={ex}
                      href={cat ? `/financeiro/despesas?situacao=all&categoria=${cat.id}` : "/financeiro/categorias"}
                      className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[12px] font-semibold text-foreground transition-colors hover:border-primary"
                    >
                      {ex}
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
