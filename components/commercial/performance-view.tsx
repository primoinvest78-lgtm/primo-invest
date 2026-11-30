"use client";

import { Clock, FileCheck2, Handshake, Target, TrendingUp, UserPlus, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Empty, kfmt, NAVY, Slicer, TICK, TOOLTIP, Visual } from "@/components/finance/finance-dashboard";
import type { TeamMember } from "@/lib/data/credit-letters";
import { byMember, funnel, monthlyCredit, summarize, type PerfData } from "@/lib/utils/commercial-performance";
import { monthLabel } from "@/lib/utils/finance";
import { formatCurrencyBRL } from "@/lib/utils/format";

function Card({ label, value, sub, icon: Icon, index, tone }: { label: string; value: string; sub?: string; icon: LucideIcon; index: number; tone?: "good" | "bad" }) {
  return (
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
      <p className={`mt-2 text-[22px] font-bold tabular-nums leading-tight ${tone === "good" ? "text-[#16a97d]" : tone === "bad" ? "text-[#e5484d]" : "text-foreground"}`}>{value}</p>
      {sub ? <p className="mt-1 text-[11px] text-card-beige-muted-foreground">{sub}</p> : null}
    </motion.div>
  );
}

const pctText = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("pt-BR")}%`);

/** Painel de Desempenho comercial (Etapa 5b), no estilo do painel do Financeiro. */
export function PerformanceView({ data, team, months, today }: { data: PerfData; team: TeamMember[]; months: string[]; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [member, setMember] = useState<string>("all");
  const memberId = member === "all" ? null : member;
  const name = (id: string) => team.find((t) => t.id === id)?.fullName || "Sem nome";

  const s = useMemo(() => summarize(data, month, memberId), [data, month, memberId]);
  const series = useMemo(() => monthlyCredit(data, months, memberId).map((p) => ({ ...p, label: monthLabel(p.key) })), [data, months, memberId]);
  const rows = useMemo(() => byMember(data, month), [data, month]);
  const fun = funnel(s);
  const hasAny = series.some((p) => p.credit > 0 || p.target > 0) || fun.some((f) => f.total > 0);

  return (
    <div className="space-y-5">
      <section className="block-navy-3d grid grid-cols-1 gap-4 rounded-2xl p-4 md:grid-cols-2 md:p-5">
        <Slicer label="Mês" value={month} options={[...months].reverse().map((m) => ({ value: m, label: monthLabel(m) }))} onChange={setMonth} />
        <Slicer label="Pessoa" value={member} options={[{ value: "all", label: "Equipe toda" }, ...team.map((t) => ({ value: t.id, label: t.fullName || "Sem nome" }))]} onChange={setMember} />
      </section>

      {!hasAny ? (
        <section className="card-premium rounded-2xl p-6 text-center">
          <p className="text-body font-semibold text-foreground">Ainda não há movimento comercial para medir.</p>
          <p className="mt-1 text-body-sm text-card-beige-muted-foreground">
            O painel enche conforme a equipe cadastra <Link href="/leads" className="font-semibold text-accent hover:underline">leads</Link>, trabalha{" "}
            <Link href="/oportunidades" className="font-semibold text-accent hover:underline">oportunidades</Link>, envia propostas e fecha operações de carta (com responsável).
            Defina as metas em <Link href="/desempenho/metas" className="font-semibold text-accent hover:underline">Metas da equipe</Link>.
          </p>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Card index={0} label="Crédito vendido" value={formatCurrencyBRL(s.creditSold)} sub={s.creditTarget ? `${pctText(s.creditPct)} da meta de ${formatCurrencyBRL(s.creditTarget)}` : "sem meta no mês"} icon={TrendingUp} tone={s.creditPct === null ? undefined : s.creditPct >= 100 ? "good" : undefined} />
        <Card index={1} label="Operações fechadas" value={String(s.operations)} sub={s.operationsTarget ? `de ${s.operationsTarget} (${pctText(s.operationsPct)})` : "sem meta no mês"} icon={Target} />
        <Card index={2} label="Propostas enviadas" value={String(s.proposalsSent)} sub={`${s.proposalsAccepted} aceita(s) · aceite ${pctText(s.acceptanceRate)}`} icon={FileCheck2} />
        <Card index={3} label="Conversão de oportunidades" value={pctText(s.winRate)} sub={`${s.opportunitiesWon} ganha(s) · ${s.opportunitiesLost} perdida(s)`} icon={Handshake} />
        <Card index={4} label="Tempo médio de venda" value={s.avgDaysToWin === null ? "—" : `${s.avgDaysToWin.toLocaleString("pt-BR")} dias`} sub="da abertura ao ganho" icon={Clock} />
        <Card index={5} label="Leads novos" value={String(s.leadsCreated)} sub={`${s.leadsConverted} convertido(s) em cliente`} icon={UserPlus} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Visual index={0} className="xl:col-span-2" title="Crédito vendido × meta" subtitle="Últimos 12 meses · barras = vendido · linha = meta">
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ left: 0, right: 8, top: 8 }} onClick={(e) => { const k = (e as { activePayload?: { payload: { key: string } }[] })?.activePayload?.[0]?.payload.key; if (k) setMonth(k); }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={52} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "credit" ? "Vendido" : "Meta"]} />
                <Legend formatter={(v) => (v === "credit" ? "Vendido" : "Meta")} wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="credit" fill="#2ecc9b" radius={[4, 4, 0, 0]} maxBarSize={30} cursor="pointer" />
                <Line type="monotone" dataKey="target" stroke={NAVY} strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3, fill: NAVY }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Visual>
        <Visual index={1} title="Funil do mês" subtitle={`${monthLabel(month)} · ${memberId ? name(memberId) : "equipe toda"}`}>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fun} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={TICK} />
                <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={140} tick={{ ...TICK, fontSize: 12 }} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v) => [String(v), "Quantidade"]} />
                <Bar dataKey="total" fill={NAVY} radius={[0, 6, 6, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Visual>
      </div>

      <Visual index={2} title={`Ranking da equipe — ${monthLabel(month)}`} subtitle="Quem tem meta ou movimento no mês · clique no nome para ver só a pessoa">
        {rows.length === 0 ? (
          <Empty text="Ninguém com meta ou movimento neste mês." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                  <th className="py-2 pr-3">Nº</th>
                  <th className="py-2 pr-3">Pessoa</th>
                  <th className="py-2 pr-3 text-right">Crédito vendido</th>
                  <th className="py-2 pr-3">Meta de crédito</th>
                  <th className="py-2 pr-3 text-right">Operações</th>
                  <th className="py-2 pr-3 text-right">Propostas (aceitas)</th>
                  <th className="py-2 text-right">Conversão</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.memberId} className="border-b border-border/60 transition-colors hover:bg-primary/5">
                    <td className="py-2 pr-3 tabular-nums text-card-beige-muted-foreground">{i + 1}</td>
                    <td className="py-2 pr-3">
                      <button type="button" onClick={() => setMember(r.memberId)} className="font-semibold text-foreground hover:text-accent hover:underline">{name(r.memberId)}</button>
                    </td>
                    <td className="py-2 pr-3 text-right font-bold tabular-nums">{formatCurrencyBRL(r.creditSold)}</td>
                    <td className="py-2 pr-3">
                      {r.creditTarget ? (
                        <div className="min-w-[160px]">
                          <div className="flex justify-between text-[11px] text-card-beige-muted-foreground">
                            <span>{formatCurrencyBRL(r.creditTarget)}</span>
                            <span className="font-semibold text-foreground">{pctText(r.creditPct)}</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/10">
                            <div className={`h-full rounded-full ${r.creditPct !== null && r.creditPct >= 100 ? "bg-[#16a97d]" : "bg-primary"}`} style={{ width: `${Math.min(r.creditPct ?? 0, 100)}%` }} />
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-card-beige-muted-foreground">sem meta</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.operations}{r.operationsTarget ? ` / ${r.operationsTarget}` : ""}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.proposalsSent} ({r.proposalsAccepted})</td>
                    <td className="py-2 text-right tabular-nums">{pctText(r.winRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[11px] text-card-beige-muted-foreground">
          Como conta: o crédito vendido é da operação de carta cadastrada no mês, para o <b>responsável</b> da operação. Propostas e oportunidades contam para o
          assessor da oportunidade; leads, para o responsável do lead.
        </p>
      </Visual>
    </div>
  );
}
