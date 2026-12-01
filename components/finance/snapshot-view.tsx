"use client";

import { Download, FileJson, Info, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { kfmt, NAVY, Slicer, TICK, TOOLTIP, Visual } from "@/components/finance/finance-dashboard";
import { Input } from "@/components/ui/input";
import { formatCurrencyBRL, formatDate, formatDateTime } from "@/lib/utils/format";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { addDays, addMonths, monthKey } from "@/lib/utils/finance";
import type { FinancialSnapshot, Metric } from "@/lib/utils/finance-snapshot";

type Preset = "mes" | "anterior" | "3m" | "12m" | "ano" | "personalizado";
const PRESET_LABEL: Record<Preset, string> = {
  mes: "Este mês",
  anterior: "Mês anterior",
  "3m": "Últimos 3 meses",
  "12m": "Últimos 12 meses",
  ano: "Este ano",
  personalizado: "Personalizado",
};

const REGIME_LABEL: Record<Metric["regime"], string> = {
  caixa: "regime de caixa",
  competencia: "regime de competência",
  previsao: "previsão",
  saldo: "saldo",
};

function presetRange(p: Preset, today: string): { de: string; ate: string } | null {
  const first = `${monthKey(today)}-01`;
  switch (p) {
    case "mes":
      return { de: first, ate: today };
    case "anterior":
      return { de: addMonths(first, -1), ate: addDays(first, -1) };
    case "3m":
      return { de: addMonths(first, -2), ate: today };
    case "12m":
      return { de: addMonths(first, -11), ate: today };
    case "ano":
      return { de: `${today.slice(0, 4)}-01-01`, ate: today };
    default:
      return null;
  }
}

function MetricCard({ m, index, tone }: { m: Metric; index: number; tone?: "income" | "expense" | "auto" }) {
  const color =
    tone === "income" ? "text-success" : tone === "expense" ? "text-destructive" : tone === "auto" ? (m.valor < 0 ? "text-destructive" : "text-success") : m.valor < 0 ? "text-destructive" : "text-foreground";
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.03 }}
      className="card-premium flex flex-col rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
    >
      <p className="break-words text-[12px] font-semibold leading-snug text-foreground">{m.descricao}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${color}`}><AnimatedNumber value={formatCurrencyBRL(m.valor)} /></p>
      <p className="mt-2 flex-1 break-words text-[11px] leading-snug text-card-beige-muted-foreground">
        <span className="font-semibold">Origem:</span> {m.regra} · <span className="italic">{REGIME_LABEL[m.regime]}</span>
      </p>
      <Link href={m.tela} className="mt-2 text-xs font-semibold text-accent hover:underline">Conferir na tela →</Link>
    </motion.div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="px-1">
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        {subtitle ? <p className="text-[12px] text-card-beige-muted-foreground">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Retrato financeiro (Etapa A2): os mesmos números, num formato só, com a
 * origem de cada um — para ler aqui, baixar para o contador ou, no futuro,
 * para a IA contadora.
 */
export function SnapshotView({ snapshot, today }: { snapshot: FinancialSnapshot; today: string }) {
  const router = useRouter();
  const s = snapshot;
  const [preset, setPreset] = useState<Preset>(() => {
    const match = (Object.keys(PRESET_LABEL) as Preset[]).find((p) => {
      const r = presetRange(p, today);
      return r && r.de === s.periodo.de && r.ate === s.periodo.ate;
    });
    return match ?? "personalizado";
  });
  const [de, setDe] = useState(s.periodo.de);
  const [ate, setAte] = useState(s.periodo.ate);
  const query = `de=${s.periodo.de}&ate=${s.periodo.ate}`;

  function go(p: Preset) {
    setPreset(p);
    const r = presetRange(p, today);
    if (r) router.push(`/financeiro/retrato?de=${r.de}&ate=${r.ate}`);
  }

  const areaChart = s.porArea.areas.map((a) => ({ name: a.nome, total: a.total }));

  return (
    <div className="space-y-6">
      <section className="block-navy-3d space-y-4 rounded-2xl p-4 md:p-5">
        <Slicer label="Período" value={preset} options={(Object.keys(PRESET_LABEL) as Preset[]).map((p) => ({ value: p, label: PRESET_LABEL[p] }))} onChange={go} />
        {preset === "personalizado" ? (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(`/financeiro/retrato?de=${de}&ate=${ate}`);
            }}
          >
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">De</p>
              <Input id="snap-de" type="date" value={de} onChange={(e) => setDe(e.target.value)} className="bg-white/95 text-foreground" />
            </div>
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-secondary-foreground/70">Até</p>
              <Input id="snap-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="bg-white/95 text-foreground" />
            </div>
            <button type="submit" className="h-9 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground transition-transform hover:-translate-y-0.5">
              Ver período
            </button>
          </form>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/financeiro/retrato?${query}&baixar=1`}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground transition-transform hover:-translate-y-0.5"
          >
            <Download className="h-4 w-4" /> Baixar retrato (arquivo para o contador e para a IA)
          </a>
          <a
            href={`/api/financeiro/retrato?${query}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/30 px-3 text-sm font-semibold text-secondary-foreground transition-colors hover:border-primary"
          >
            <FileJson className="h-4 w-4" /> Ver no formato que a IA lê
          </a>
        </div>
      </section>

      <div className="card-premium flex flex-wrap items-start gap-3 rounded-2xl p-4 text-[12px] text-card-beige-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p className="min-w-0 flex-1">
          Período <strong className="text-foreground">{formatDate(s.periodo.de)} a {formatDate(s.periodo.ate)}</strong> · gerado em {formatDateTime(s.geradoEm)} · formato versão {s.versao}.
          Cada número mostra de onde veio (a regra e o regime) e tem o atalho para conferir na tela. Só o dinheiro da Primo Invest — nada de clientes.
        </p>
      </div>

      {s.avisos.length ? (
        <div className="space-y-2">
          {s.avisos.map((a) => (
            <p key={a} className="flex items-start gap-2 rounded-xl border border-warning/50 bg-warning/15 px-3 py-2 text-[13px] font-semibold text-foreground">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> {a}
            </p>
          ))}
        </div>
      ) : null}

      <Section title="Saldos" subtitle="Quanto dinheiro a Primo Invest tem hoje">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <MetricCard m={s.saldos.total} index={0} />
          <div className="card-premium rounded-2xl p-4 md:col-span-2">
            <p className="text-[12px] font-semibold text-foreground">Por conta</p>
            <ul className="mt-2 divide-y divide-border/60">
              {s.saldos.contas.map((c) => (
                <li key={c.nome} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5 text-sm">
                  <span className="min-w-0 break-words">
                    {c.nome} <span className="text-[11px] text-card-beige-muted-foreground">({c.tipo}{c.ativa ? "" : ", inativa"}{c.exemplo ? ", exemplo" : ""})</span>
                  </span>
                  <span className={`font-semibold tabular-nums ${c.saldo < 0 ? "text-destructive" : "text-foreground"}`}>{formatCurrencyBRL(c.saldo)}</span>
                </li>
              ))}
              {s.saldos.contas.length === 0 ? <li className="py-2 text-xs text-card-beige-muted-foreground">Nenhuma conta cadastrada.</li> : null}
            </ul>
          </div>
        </div>
      </Section>

      <Section title="Resultado" subtitle="Quanto entrou, quanto saiu e quanto sobrou — nos dois regimes">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricCard m={s.resultado.caixa.receitas} index={0} tone="income" />
          <MetricCard m={s.resultado.caixa.despesas} index={1} tone="expense" />
          <MetricCard m={s.resultado.caixa.resultado} index={2} tone="auto" />
          <MetricCard m={s.resultado.competencia.receitas} index={3} tone="income" />
          <MetricCard m={s.resultado.competencia.despesas} index={4} tone="expense" />
          <MetricCard m={s.resultado.competencia.resultado} index={5} tone="auto" />
        </div>
      </Section>

      <Section title="Custos fixos, variáveis e outros" subtitle="Despesas pagas no período, pelo tipo">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <MetricCard m={s.custos.fixos} index={0} tone="expense" />
          <MetricCard m={s.custos.variaveis} index={1} tone="expense" />
          <MetricCard m={s.custos.extraordinarios} index={2} tone="expense" />
          <MetricCard m={s.custos.compraDeBens} index={3} tone="expense" />
          <MetricCard m={s.custos.semTipo} index={4} tone="expense" />
        </div>
      </Section>

      <Section title="Para onde vai o dinheiro" subtitle={`Por área da empresa e por categoria · ${s.porArea.regra}`}>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Visual index={0} title="Despesas por área (centro de custo)" subtitle="Pagas no período" href="/financeiro/categorias" hrefLabel="Áreas →">
            {areaChart.length === 0 ? (
              <p className="py-8 text-center text-body-sm text-card-beige-muted-foreground">Nenhuma despesa paga no período.</p>
            ) : (
              <>
                <div className="w-full" style={{ height: Math.max(160, areaChart.length * 38) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={areaChart} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
                      <XAxis type="number" tickLine={false} axisLine={false} tick={TICK} tickFormatter={kfmt} />
                      <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={120} tick={{ ...TICK, fontSize: 12 }} />
                      <Tooltip contentStyle={TOOLTIP} formatter={(v) => [formatCurrencyBRL(Number(v)), "Pago"]} />
                      <Bar dataKey="total" radius={[0, 6, 6, 0]} maxBarSize={22}>
                        {areaChart.map((a) => <Cell key={a.name} fill={a.name === "Sem área" ? "var(--warning)" : NAVY} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-2 divide-y divide-border/60 text-sm">
                  {s.porArea.areas.map((a) => (
                    <li key={a.nome} className="flex justify-between gap-2 py-1">
                      <span>{a.nome}</span>
                      <span className="tabular-nums">{formatCurrencyBRL(a.total)} · {a.participacao.toLocaleString("pt-BR")}%</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Visual>
          <Visual index={1} title="Por categoria" subtitle={s.porCategoria.regra} href="/financeiro/resultado" hrefLabel="Resultado →">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(["receitas", "despesas"] as const).map((k) => (
                <div key={k}>
                  <p className={`text-xs font-bold uppercase ${k === "receitas" ? "text-success" : "text-destructive"}`}>{k === "receitas" ? "De onde veio" : "Para onde foi"}</p>
                  <ul className="mt-1 divide-y divide-border/60 text-sm">
                    {s.porCategoria[k].map((c) => (
                      <li key={c.nome} className="flex justify-between gap-2 py-1">
                        <span className="min-w-0 break-words">{c.nome}</span>
                        <span className="shrink-0 tabular-nums">{formatCurrencyBRL(c.total)}</span>
                      </li>
                    ))}
                    {s.porCategoria[k].length === 0 ? <li className="py-1 text-xs text-card-beige-muted-foreground">Nada no período.</li> : null}
                  </ul>
                </div>
              ))}
            </div>
          </Visual>
        </div>
      </Section>

      <Section title="Mês a mês" subtitle="Regime de caixa · fixos e variáveis pagos">
        <div className="card-premium overflow-x-auto rounded-2xl p-4">
          <table className="w-full min-w-[620px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                <th className="py-2 pr-3">Mês</th>
                <th className="py-2 pr-3 text-right">Receitas</th>
                <th className="py-2 pr-3 text-right">Despesas</th>
                <th className="py-2 pr-3 text-right">Resultado</th>
                <th className="py-2 pr-3 text-right">Fixos</th>
                <th className="py-2 pr-3 text-right">Variáveis</th>
                <th className="py-2">Fechamento</th>
              </tr>
            </thead>
            <tbody>
              {s.mensal.map((m) => {
                const f = s.fechamentos.find((x) => x.mes === m.mes);
                return (
                  <tr key={m.mes} className="border-b border-border/60">
                    <td className="py-1.5 pr-3 font-semibold">{m.rotulo}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums text-success">{formatCurrencyBRL(m.receitas)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums text-destructive">{formatCurrencyBRL(m.despesas)}</td>
                    <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums ${m.resultado < 0 ? "text-destructive" : "text-foreground"}`}>{formatCurrencyBRL(m.resultado)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{formatCurrencyBRL(m.fixos)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{formatCurrencyBRL(m.variaveis)}</td>
                    <td className="py-1.5 text-xs">
                      <Link href="/financeiro/fechamento" className="text-accent hover:underline">{f?.situacao ?? "aberto"}</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Vencimentos" subtitle="O que ainda falta pagar e receber (previsão)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard m={s.vencimentos.pagar.vencidas} index={0} tone="expense" />
          <MetricCard m={s.vencimentos.pagar.hoje} index={1} tone="expense" />
          <MetricCard m={s.vencimentos.pagar.proximos7} index={2} tone="expense" />
          <MetricCard m={s.vencimentos.pagar.proximos30} index={3} tone="expense" />
          <MetricCard m={s.vencimentos.pagar.totalEmAberto} index={4} tone="expense" />
          <MetricCard m={s.vencimentos.receber.atrasados} index={5} tone="income" />
          <MetricCard m={s.vencimentos.receber.proximos30} index={6} tone="income" />
          <MetricCard m={s.vencimentos.receber.totalEmAberto} index={7} tone="income" />
        </div>
      </Section>

      <Section title="Projeção de caixa" subtitle={s.projecao.regra}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <MetricCard m={s.projecao.menorSaldo} index={0} tone="auto" />
          <div className="card-premium overflow-x-auto rounded-2xl p-4 md:col-span-2">
            <div className="flex min-w-[520px] gap-1">
              {s.projecao.semanas.map((w) => (
                <div key={w.semana} className="flex-1 text-center">
                  <p className="text-[10px] text-card-beige-muted-foreground">{w.semana}</p>
                  <p className={`text-[11px] font-semibold tabular-nums ${w.saldo < 0 ? "text-destructive" : "text-foreground"}`}>{kfmt(w.saldo)}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section title={`Pendências do mês atual (${s.pendenciasDoMesAtual.mes.split("-").reverse().join("/")})`} subtitle={`${s.pendenciasDoMesAtual.total} pendência(s) que contam para o fechamento`}>
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {s.pendenciasDoMesAtual.itens.map((i) => (
            <li key={i.tipo}>
              <Link
                href={i.tela}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm transition-all hover:-translate-y-0.5 hover:border-primary/60 ${
                  i.quantidade && i.contaComoPendencia ? "border-warning/60 bg-warning/10" : "border-border/60"
                }`}
              >
                <span className="min-w-0 break-words">{i.descricao}</span>
                <span className="shrink-0 font-bold tabular-nums">{i.quantidade}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <p className="px-1 text-[11px] text-card-beige-muted-foreground">
        Contagens: {s.contagens.lancamentos} lançamentos ({s.contagens.emAberto} em aberto, {s.contagens.quitados} quitados, {s.contagens.cancelados} cancelados),{" "}
        {s.contagens.movimentacoes} movimentações ativas{s.contagens.exemplos ? `, ${s.contagens.exemplos} de exemplo` : ""}.
      </p>
    </div>
  );
}
