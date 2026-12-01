"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { EXPENSE, kfmt, Slicer, TICK, TOOLTIP, Visual } from "@/components/finance/finance-dashboard";
import { Input } from "@/components/ui/input";
import { saveFinanceCategory, saveFinanceCostCenter } from "@/lib/actions/finance";
import { reportActionError } from "@/lib/utils/action-error";
import { formatCurrencyBRL } from "@/lib/utils/format";
import { addDays, addMonths, areaBudgetStatus, budgetStatus, monthKey, NATURE_LABEL, type FinanceCategory, type FinanceCostCenter, type FinanceEntry, type FinanceMovement } from "@/lib/utils/finance";

type Period = "mes" | "anterior" | "3m" | "ano";
const PERIOD_LABEL: Record<Period, string> = { mes: "Este mês", anterior: "Mês anterior", "3m": "Últimos 3 meses", ano: "Este ano" };

function range(p: Period, today: string) {
  const first = `${monthKey(today)}-01`;
  if (p === "anterior") return { from: addMonths(first, -1), to: addDays(first, -1) };
  if (p === "3m") return { from: addMonths(first, -2), to: today };
  if (p === "ano") return { from: `${today.slice(0, 4)}-01-01`, to: today };
  return { from: first, to: today };
}

function AreaBudgetInput({ c, canWrite }: { c: FinanceCostCenter; canWrite: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(c.monthlyBudget ? String(c.monthlyBudget).replace(".", ",") : "");
  const [error, setError] = useState<string | null>(null);
  if (!canWrite) return <span className="tabular-nums">{c.monthlyBudget ? formatCurrencyBRL(c.monthlyBudget) : "—"}</span>;
  async function save() {
    const raw = value.trim();
    const v = raw ? Number(raw.replace(/\./g, "").replace(",", ".")) : null;
    if (raw && !(v !== null && Number.isFinite(v) && v >= 0)) return setError("Valor inválido");
    if ((v ?? null) === (c.monthlyBudget ?? null)) return;
    setError(null);
    try {
      const r = await saveFinanceCostCenter({ id: c.id, name: c.name, isActive: c.isActive, monthlyBudget: v });
      if (!r.ok) return setError(r.error);
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível salvar o orçamento da área.");
    }
  }
  return (
    <span className="inline-flex items-center gap-1">
      <Input aria-label={`Orçamento mensal da área ${c.name}`} inputMode="decimal" value={value} placeholder="sem" onChange={(e) => setValue(e.target.value)} onBlur={save} className="h-8 w-28 text-right" />
      {error ? <span className="text-[10px] text-destructive">{error}</span> : null}
    </span>
  );
}

function BudgetInput({ c, canWrite }: { c: FinanceCategory; canWrite: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(c.monthlyBudget ? String(c.monthlyBudget).replace(".", ",") : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!canWrite) return <span className="tabular-nums">{c.monthlyBudget ? formatCurrencyBRL(c.monthlyBudget) : "—"}</span>;
  async function save() {
    const raw = value.trim();
    const v = raw ? Number(raw.replace(/\./g, "").replace(",", ".")) : null;
    if (raw && !(v !== null && Number.isFinite(v) && v >= 0)) return setError("Valor inválido");
    if ((v ?? null) === (c.monthlyBudget ?? null)) return;
    setBusy(true);
    setError(null);
    try {
      const r = await saveFinanceCategory({ id: c.id, kind: c.kind, name: c.name, isActive: c.isActive, defaultNature: c.defaultNature, monthlyBudget: v });
      if (!r.ok) return setError(r.error);
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível salvar o orçamento.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex items-center gap-1">
      <Input aria-label={`Orçamento mensal de ${c.name}`} inputMode="decimal" value={value} placeholder="sem" onChange={(e) => setValue(e.target.value)} onBlur={save} className="h-8 w-28 text-right" />
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      {error ? <span className="text-[10px] text-destructive">{error}</span> : null}
    </span>
  );
}

/**
 * Orçamento e planejamento (itens 2.8 e 9 do pedido): para cada categoria de
 * despesa, o orçamento mensal (editável aqui mesmo), o orçado no período,
 * o utilizado, o restante, o % consumido e a projeção até o fim do mês.
 * Atenção a partir de 80%; acima de 100% = estourou (o sino também avisa).
 */
export function BudgetView({
  categories,
  costCenters = [],
  entries = [],
  movements,
  today,
  canWrite,
}: {
  categories: FinanceCategory[];
  costCenters?: FinanceCostCenter[];
  entries?: FinanceEntry[];
  movements: FinanceMovement[];
  today: string;
  canWrite: boolean;
}) {
  const [period, setPeriod] = useState<Period>("mes");
  const { from, to } = range(period, today);
  const rows = budgetStatus({ categories, movements, from, to, today });
  const areaRows = areaBudgetStatus({ costCenters, entries, movements, from, to, today });
  const areaById = new Map(areaRows.map((r) => [r.categoryId, r]));
  const expenseCats = categories.filter((c) => c.kind === "expense" && c.isActive);
  const byId = new Map(rows.map((r) => [r.categoryId, r]));
  const totBudget = rows.reduce((s, r) => s + r.budget, 0);
  const totSpent = rows.reduce((s, r) => s + r.spent, 0);
  const over = [...rows, ...areaRows.map((r) => ({ ...r, name: `área ${r.name}` }))].filter((r) => r.status === "estourou");
  const warn = [...rows, ...areaRows.map((r) => ({ ...r, name: `área ${r.name}` }))].filter((r) => r.status === "atencao");

  return (
    <div className="space-y-5">
      <section className="block-navy-3d rounded-2xl p-4 md:p-5">
        <Slicer label="Período" value={period} options={(Object.keys(PERIOD_LABEL) as Period[]).map((p) => ({ value: p, label: PERIOD_LABEL[p] }))} onChange={setPeriod} />
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Orçamento aprovado", value: totBudget, hint: "Soma dos orçamentos das categorias no período" },
          { label: "Valor já utilizado", value: totSpent, hint: "Despesas pagas nas categorias com orçamento" },
          { label: "Valor restante", value: totBudget - totSpent, hint: "Orçado menos utilizado" },
          { label: "Percentual consumido", value: null as number | null, pct: totBudget ? Math.round((totSpent / totBudget) * 1000) / 10 : 0, hint: "Utilizado ÷ orçado" },
        ].map((k, i) => (
          <motion.div key={k.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: i * 0.04 }} className="card-premium rounded-2xl p-4">
            <p className="text-[13px] font-bold text-foreground">{k.label}</p>
            <p className="text-[11px] text-card-beige-muted-foreground">{k.hint}</p>
            <p className={`mt-2 text-[22px] font-bold tabular-nums ${k.value !== null && k.value < 0 ? "text-destructive" : "text-foreground"}`}>
              {k.value === null ? `${k.pct!.toLocaleString("pt-BR")}%` : formatCurrencyBRL(k.value)}
            </p>
          </motion.div>
        ))}
      </div>

      {over.length || warn.length ? (
        <div className="space-y-2">
          {over.map((r) => (
            <p key={r.categoryId} className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive">
              <AlertTriangle className="h-4 w-4" /> Orçamento estourado em {r.name}: {formatCurrencyBRL(r.spent)} de {formatCurrencyBRL(r.budget)} ({r.usedPct.toLocaleString("pt-BR")}%).
            </p>
          ))}
          {warn.map((r) => (
            <p key={r.categoryId} className="flex items-center gap-2 rounded-xl border border-warning/50 bg-warning/15 px-3 py-2 text-sm font-semibold text-foreground">
              <AlertTriangle className="h-4 w-4 text-warning" /> {r.name} já usou {r.usedPct.toLocaleString("pt-BR")}% do orçamento.
            </p>
          ))}
        </div>
      ) : null}

      {rows.length ? (
        <Visual index={0} title="Orçado × realizado por categoria" subtitle={PERIOD_LABEL[period]}>
          <div className="w-full" style={{ height: Math.max(200, rows.length * 44) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows.map((r) => ({ name: r.name, orcado: r.budget, realizado: r.spent, status: r.status }))} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis type="number" tickLine={false} axisLine={false} tick={TICK} tickFormatter={kfmt} />
                <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={150} tick={{ ...TICK, fontSize: 12 }} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "orcado" ? "Orçado" : "Realizado"]} />
                <Legend formatter={(v) => (v === "orcado" ? "Orçado" : "Realizado")} wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="orcado" fill="var(--chart-2)" radius={[0, 4, 4, 0]} maxBarSize={14} />
                <Bar dataKey="realizado" radius={[0, 4, 4, 0]} maxBarSize={14}>
                  {rows.map((r) => <Cell key={r.categoryId} fill={r.status === "estourou" ? EXPENSE : r.status === "atencao" ? "var(--warning)" : "var(--primary)"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Visual>
      ) : null}

      <Visual index={1} title="Orçamento por categoria de despesa" subtitle={canWrite ? "Digite o orçamento mensal e clique fora do campo para salvar. Em branco = sem orçamento." : "Orçamento mensal de cada categoria."}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                <th className="py-2 pr-3">Categoria</th>
                <th className="py-2 pr-3">Tipo</th>
                <th className="py-2 pr-3 text-right">Orçamento mensal</th>
                <th className="py-2 pr-3 text-right">Orçado no período</th>
                <th className="py-2 pr-3 text-right">Utilizado</th>
                <th className="py-2 pr-3 text-right">Restante</th>
                <th className="py-2 pr-3 text-right">Consumido</th>
                <th className="py-2 text-right">Projeção do mês</th>
              </tr>
            </thead>
            <tbody>
              {expenseCats.map((c) => {
                const r = byId.get(c.id);
                return (
                  <tr key={c.id} className={`border-b border-border/60 ${r?.status === "estourou" ? "bg-destructive/10" : r?.status === "atencao" ? "bg-warning/10" : ""}`}>
                    <td className="py-1.5 pr-3">
                      <Link href={`/financeiro/despesas?situacao=all&categoria=${c.id}`} className="font-semibold hover:text-accent hover:underline">{c.name}</Link>
                    </td>
                    <td className="py-1.5 pr-3 text-xs text-card-beige-muted-foreground">{c.defaultNature ? NATURE_LABEL[c.defaultNature] : "—"}</td>
                    <td className="py-1.5 pr-3 text-right"><BudgetInput c={c} canWrite={canWrite} /></td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r ? formatCurrencyBRL(r.budget) : "—"}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r ? formatCurrencyBRL(r.spent) : "—"}</td>
                    <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums ${r && r.difference < 0 ? "text-destructive" : ""}`}>{r ? formatCurrencyBRL(r.difference) : "—"}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r ? `${r.usedPct.toLocaleString("pt-BR")}%` : "—"}</td>
                    <td className="py-1.5 text-right tabular-nums text-card-beige-muted-foreground">{r?.projected !== null && r?.projected !== undefined ? formatCurrencyBRL(r.projected) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Visual>

      <Visual index={2} title="Orçamento por área (centro de custo)" subtitle={canWrite ? "Limite mensal de cada área. Utilizado = despesas pagas na área, pela divisão de cada lançamento." : "Limite mensal de cada área."}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                <th className="py-2 pr-3">Área</th>
                <th className="py-2 pr-3 text-right">Orçamento mensal</th>
                <th className="py-2 pr-3 text-right">Orçado no período</th>
                <th className="py-2 pr-3 text-right">Utilizado</th>
                <th className="py-2 pr-3 text-right">Restante</th>
                <th className="py-2 pr-3 text-right">Consumido</th>
                <th className="py-2 text-right">Projeção do mês</th>
              </tr>
            </thead>
            <tbody>
              {costCenters.filter((c) => c.isActive).map((c) => {
                const r = areaById.get(c.id);
                return (
                  <tr key={c.id} className={`border-b border-border/60 ${r?.status === "estourou" ? "bg-destructive/10" : r?.status === "atencao" ? "bg-warning/10" : ""}`}>
                    <td className="py-1.5 pr-3">
                      <Link href={`/financeiro/despesas?situacao=all&area=${c.id}`} className="font-semibold hover:text-accent hover:underline">{c.name}</Link>
                    </td>
                    <td className="py-1.5 pr-3 text-right"><AreaBudgetInput c={c} canWrite={canWrite} /></td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r ? formatCurrencyBRL(r.budget) : "—"}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r ? formatCurrencyBRL(r.spent) : "—"}</td>
                    <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums ${r && r.difference < 0 ? "text-destructive" : ""}`}>{r ? formatCurrencyBRL(r.difference) : "—"}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r ? `${r.usedPct.toLocaleString("pt-BR")}%` : "—"}</td>
                    <td className="py-1.5 text-right tabular-nums text-card-beige-muted-foreground">{r?.projected !== null && r?.projected !== undefined ? formatCurrencyBRL(r.projected) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-card-beige-muted-foreground">
          Utilizado = despesas pagas no período. Projeção do mês = o ritmo de gasto até hoje levado até o fim do mês (só no mês atual). O sino avisa quando uma categoria chega a 80% e quando estoura.
        </p>
      </Visual>
    </div>
  );
}
