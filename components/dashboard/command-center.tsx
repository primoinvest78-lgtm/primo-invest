"use client";

import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarClock,
  ChevronRight,
  FileWarning,
  Files,
  HandCoins,
  HeartHandshake,
  Landmark,
  Receipt,
  Trophy,
  WalletCards,
  type LucideIcon,
  Lock,
  Shuffle,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { AnimatedNumber } from "@/components/ui/animated-number";
import type { CommandAttentionItem, CommandCenterData } from "@/lib/data/command-center";
import { formatCurrencyBRL } from "@/lib/utils/format";

type Tile = { label: string; value: string; sub?: string; href: string; icon: LucideIcon; tone?: "danger" | "warning" };

const SOURCE_ICON: Record<CommandAttentionItem["source"], LucideIcon> = {
  cartas: WalletCards,
  pagamentos: Receipt,
  documentos: Files,
  relacionamento: HeartHandshake,
  financeiro: Landmark,
};

const SOURCE_LABEL: Record<CommandAttentionItem["source"], string> = {
  cartas: "Cartas de Crédito",
  pagamentos: "Pagamentos",
  documentos: "Documentos",
  relacionamento: "Relacionamento",
  financeiro: "Gestão Financeira",
};

const STRIPE: Record<CommandAttentionItem["severity"], string> = {
  critical: "border-l-destructive",
  warning: "border-l-warning",
  info: "border-l-info",
};

const SEVERITY_LABEL: Record<CommandAttentionItem["severity"], string> = {
  critical: "Urgente",
  warning: "Atenção",
  info: "Acompanhar",
};

const VISIBLE = 10;

function TileCard({ tile, index }: { tile: Tile; index: number }) {
  const Icon = tile.icon;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: index * 0.04 }}>
      <Link
        href={tile.href}
        className="card-premium group flex h-full flex-col justify-between rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="text-label font-bold uppercase text-card-beige-muted-foreground">{tile.label}</span>
          <Icon className="h-4 w-4 shrink-0 text-primary" />
        </span>
        <span
          className={[
            "mt-2 block text-2xl font-bold tabular-nums",
            tile.tone === "danger" ? "text-destructive" : tile.tone === "warning" ? "text-warning" : "text-foreground",
          ].join(" ")}
        >
          <AnimatedNumber value={tile.value} />
        </span>
        {tile.sub ? <span className="mt-1 block text-caption text-card-beige-muted-foreground">{tile.sub}</span> : null}
      </Link>
    </motion.div>
  );
}

function ChartCard({ title, subtitle, children, index }: { title: string; subtitle: string; children: React.ReactNode; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 + index * 0.06 }}
      className="card-premium min-w-0 rounded-2xl p-5"
    >
      <h3 className="text-h3 font-bold text-foreground">{title}</h3>
      <p className="mt-0.5 text-caption text-card-beige-muted-foreground">{subtitle}</p>
      <div className="mt-3 h-[220px] w-full">{children}</div>
    </motion.div>
  );
}

const TOOLTIP_STYLE = { borderRadius: 14, border: "1px solid var(--border)", background: "var(--card)", color: "var(--foreground)" };
const TICK = { fill: "var(--card-beige-muted-foreground)", fontSize: 11 };

/**
 * Centro de comando (Etapa 3a): a operação da Primo Invest no Painel —
 * cartas, parcelas, pagamentos e documentos — e uma lista única do que
 * precisa de atenção agora, de todos os módulos, por gravidade.
 */
export function CommandCenter({ data }: { data: CommandCenterData }) {
  const [showAll, setShowAll] = useState(false);
  const { letters, installments, payments, documents } = data;

  const tiles: Tile[] = [
    { label: "Cartas na carteira", value: String(letters.total), sub: `${letters.contemplated} contempladas`, href: "/cartas-de-credito/carteira", icon: WalletCards },
    { label: "Crédito contratado", value: formatCurrencyBRL(letters.contractedCredit), href: "/cartas-de-credito", icon: Trophy },
    {
      label: "Parcelas em atraso",
      value: String(installments.overdue),
      sub: installments.overdue ? formatCurrencyBRL(installments.overdueAmount) : "Nenhuma",
      href: "/consorcios/parcelas",
      icon: AlertTriangle,
      tone: installments.overdue ? "danger" : undefined,
    },
    {
      label: "Vencem em 7 dias",
      value: String(installments.dueIn7),
      sub: installments.dueIn7 ? formatCurrencyBRL(installments.dueIn7Amount) : "Nenhuma",
      href: "/consorcios/parcelas",
      icon: CalendarClock,
      tone: installments.dueIn7 ? "warning" : undefined,
    },
    {
      label: "Documentação incompleta",
      value: String(letters.documentationIncomplete),
      sub: "Cartas sem todos os documentos",
      href: "/cartas-de-credito/documentos",
      icon: FileWarning,
      tone: letters.documentationIncomplete ? "warning" : undefined,
    },
    { label: "Transferências em aberto", value: String(letters.transfersPending), href: "/cartas-de-credito/transferencias", icon: ArrowLeftRight },
    {
      label: "Documentos vencidos",
      value: String(documents.expired),
      sub: `${documents.pending} pendentes · ${documents.expiring} vencendo`,
      href: "/documentos/documentos",
      icon: Files,
      tone: documents.expired ? "danger" : undefined,
    },
    ...(payments
      ? [
          {
            label: "Comprovantes para revisar",
            value: String(payments.awaitingReview + payments.exceptions),
            sub: `${payments.exceptions} ${payments.exceptions === 1 ? "exceção" : "exceções"}`,
            href: "/pagamentos",
            icon: Receipt,
            tone: payments.exceptions ? ("warning" as const) : undefined,
          },
        ]
      : []),
    // Etapa 4d: o dinheiro da própria Primo Invest (só com a permissão do Financeiro).
    ...(data.finance
      ? [
          {
            label: "Saldo em conta (Primo Invest)",
            value: formatCurrencyBRL(data.finance.balance),
            sub: `${data.finance.accounts} conta(s) ativa(s)`,
            href: "/financeiro/contas",
            icon: Landmark,
            tone: data.finance.balance < 0 ? ("danger" as const) : undefined,
          },
          {
            label: "A pagar em 7 dias",
            value: formatCurrencyBRL(data.finance.payIn7),
            sub: data.finance.payOverdueCount ? `${formatCurrencyBRL(data.finance.payOverdue)} já atrasado` : "Nada atrasado",
            href: data.finance.payOverdueCount ? "/financeiro/contas-a-pagar?situacao=overdue" : "/financeiro/contas-a-pagar?situacao=7d",
            icon: CalendarClock,
            tone: data.finance.payOverdueCount ? ("danger" as const) : data.finance.payIn7Count ? ("warning" as const) : undefined,
          },
          {
            label: "A receber atrasado",
            value: formatCurrencyBRL(data.finance.receiveOverdue),
            sub: `${data.finance.receiveOverdueCount} lançamento(s)`,
            href: "/financeiro/contas-a-receber?situacao=overdue",
            icon: AlertTriangle,
            tone: data.finance.receiveOverdueCount ? ("warning" as const) : undefined,
          },
          {
            label: "Comissões a aprovar",
            value: formatCurrencyBRL(data.finance.commissionsPending),
            sub: `${data.finance.commissionsPendingCount} comissão(ões)`,
            href: "/financeiro/comissoes",
            icon: HandCoins,
            tone: data.finance.commissionsPendingCount ? ("warning" as const) : undefined,
          },
          {
            label: "Despesas fixas do mês",
            value: formatCurrencyBRL(data.finance.fixedMonth),
            sub: "Pagas neste mês · existem todo mês",
            href: "/financeiro/despesas?natureza=fixed&situacao=settled",
            icon: Lock,
            tone: undefined,
          },
          {
            label: "Despesas variáveis do mês",
            value: formatCurrencyBRL(data.finance.variableMonth),
            sub: "Pagas neste mês · acompanham o movimento",
            href: "/financeiro/despesas?natureza=variable&situacao=settled",
            icon: Shuffle,
            tone: undefined,
          },
        ]
      : []),
  ];

  const items = showAll ? data.attention : data.attention.slice(0, VISIBLE);
  const hasDue = data.charts.dueNext30.some((w) => w.total > 0);

  return (
    <section className="min-w-0 space-y-5" aria-labelledby="command-center-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-label font-bold uppercase text-primary">Centro de comando</p>
          <h2 id="command-center-title" className="mt-1 text-h2 font-bold text-foreground">
            O que está acontecendo na Primo Invest
          </h2>
        </div>
        <span className="text-caption text-card-beige-muted-foreground">Números iguais aos de cada módulo · clique para abrir</span>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t, i) => (
          <TileCard key={t.label} tile={t} index={i} />
        ))}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="card-premium min-w-0 rounded-2xl p-5 md:p-6"
        >
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-h2 font-bold text-foreground">Atenção agora</h3>
            <span className="text-xs text-card-beige-muted-foreground">
              {data.attention.length === 0 ? "Nada pendente" : `${data.attention.length} ${data.attention.length === 1 ? "ponto" : "pontos"}, do mais urgente ao menos`}
            </span>
          </div>
          {data.attention.length === 0 ? (
            <p className="text-body-sm text-card-beige-muted-foreground">
              Nenhuma parcela em atraso, documento vencido, pagamento a revisar, tarefa atrasada ou outro ponto pendente.
            </p>
          ) : (
            <ul className="space-y-2">
              {items.map((item, i) => {
                const Icon = SOURCE_ICON[item.source];
                return (
                  <motion.li
                    key={`${item.source}-${item.href}-${item.title}`}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.3) }}
                  >
                    <Link
                      href={item.href}
                      className={`group flex items-center justify-between gap-3 rounded-xl border border-black/10 border-l-4 bg-black/5 px-3.5 py-2.5 transition-all duration-200 hover:translate-x-0.5 hover:bg-black/10 ${STRIPE[item.severity]}`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0 text-card-beige-muted-foreground" />
                        <span className="min-w-0">
                          <span className="block line-clamp-2 break-words text-sm font-semibold text-foreground">{item.title}</span>
                          <span className="block line-clamp-2 break-words text-xs text-card-beige-muted-foreground">
                            {SEVERITY_LABEL[item.severity]} · {SOURCE_LABEL[item.source]} · {item.detail}
                          </span>
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-card-beige-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </motion.li>
                );
              })}
            </ul>
          )}
          {data.attention.length > VISIBLE ? (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-3 text-xs font-semibold text-accent hover:underline">
              {showAll ? "Mostrar menos" : `Ver mais ${data.attention.length - VISIBLE}`}
            </button>
          ) : null}
        </motion.div>

        <div className="grid min-w-0 grid-cols-1 gap-5">
          <ChartCard title="Cartas por situação" subtitle="Quantidade de cartas na carteira" index={0}>
            {data.charts.lettersByStatus.length === 0 ? (
              <p className="pt-10 text-center text-body-sm text-card-beige-muted-foreground">Nenhuma carta na carteira.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.lettersByStatus} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
                  <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={TICK} />
                  <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={110} tick={{ ...TICK, fontSize: 12 }} />
                  <Tooltip cursor={{ fill: "rgba(46, 204, 155, 0.08)" }} contentStyle={TOOLTIP_STYLE} formatter={(v) => [String(v), "Cartas"]} />
                  <Bar dataKey="total" fill="var(--primary)" radius={[0, 6, 6, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
          <ChartCard title="Vencimentos nos próximos 30 dias" subtitle="Valor das parcelas em aberto, por semana" index={1}>
            {!hasDue ? (
              <p className="pt-10 text-center text-body-sm text-card-beige-muted-foreground">Nenhuma parcela vence nos próximos 30 dias.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.dueNext30} margin={{ left: 0, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={TICK} />
                  <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                  <Tooltip cursor={{ fill: "rgba(46, 204, 155, 0.08)" }} contentStyle={TOOLTIP_STYLE} formatter={(v) => [formatCurrencyBRL(Number(v)), "A vencer"]} />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {data.charts.dueNext30.map((w, i) => (
                      <Cell key={w.name} fill={i === 0 ? "var(--warning)" : "var(--primary)"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </div>
      </div>
    </section>
  );
}
