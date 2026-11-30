"use client";

import {
  AlarmClock,
  BriefcaseBusiness,
  FolderKanban,
  Landmark,
  TrendingUp,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";

import type { CommandCenterData } from "@/lib/data/command-center";
import type { DashboardData, DashboardIconKey } from "@/lib/data/dashboard";
import { ReportShortcutButton } from "@/components/reports/report-shortcut-button";
import { formatMonthLabel } from "@/lib/utils/format";

/** Saudação pela hora de Brasília (mesma no servidor e no navegador). */
function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: "America/Sao_Paulo" }).format(new Date()));
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

/**
 * Componentes de ícone não atravessam a fronteira Server -> Client
 * Component (React error #441) — por isso o dado do servidor carrega
 * só a chave (DashboardIconKey) e esse mapa resolve pro componente
 * real aqui, já do lado client.
 */
const DASHBOARD_ICONS: Record<DashboardIconKey, LucideIcon> = {
  landmark: Landmark,
  briefcase: BriefcaseBusiness,
  users: Users,
  "trending-up": TrendingUp,
  "folder-kanban": FolderKanban,
  "user-x": UserX,
  "alarm-clock": AlarmClock,
};

import { AllocationChart } from "./allocation-chart";
import { CommandCenter } from "./command-center";
import { MyDay } from "./my-day";
import type { MyDayData } from "@/lib/data/my-day";
import { GoalsSummary } from "./goals-summary";
import { KpiCard } from "./kpi-card";
import { PipelineSummary } from "./pipeline-summary";
import { RecentActivity } from "./recent-activity";
import { RelationshipSummary } from "./relationship-summary";
import { WealthChart } from "./wealth-chart";

/** Períodos que filtram de verdade a evolução patrimonial (dados mensais). */
const periods = [
  { label: "3 meses", months: 3 },
  { label: "6 meses", months: 6 },
  { label: "12 meses", months: 12 },
];

export function DashboardOverview({ data, command, myDay = null }: { data: DashboardData; command: CommandCenterData; myDay?: MyDayData | null }) {
  const [selectedPeriod, setSelectedPeriod] = useState("12 meses");

  const months = periods.find((p) => p.label === selectedPeriod)?.months ?? 12;
  const wealthTrend = data.wealthTrend.slice(-months).map((point) => ({
    ...point,
    month: formatMonthLabel(point.month),
  }));

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <section className="flex min-w-0 flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-accent">Visão executiva</p>

          <h1 className="mt-2 text-display font-bold text-foreground">Dashboard</h1>

          <p className="mt-2 max-w-2xl text-body leading-6 text-muted-foreground">
            Patrimônio, relacionamento e operação em uma única visão.
          </p>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          {periods.map(({ label: period }) => {
            const active = selectedPeriod === period;

            return (
              <button
                key={period}
                type="button"
                onClick={() => setSelectedPeriod(period)}
                aria-pressed={active}
                title={`Mostrar a evolução patrimonial dos últimos ${period}`}
                className={[
                  "min-h-9 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors duration-150",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
                ].join(" ")}
              >
                {period}
              </button>
            );
          })}
          <ReportShortcutButton type="executivo" label="Relatório executivo" />
        </div>
      </section>

      {/* OPERATIONAL SUMMARY */}
      <section className="min-w-0 rounded-2xl border border-secondary-foreground/10 bg-secondary p-5 md:p-6">
        <div className="flex min-w-0 flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <p className="text-label font-bold uppercase text-primary">Resumo operacional</p>

            <h2 className="mt-2 text-h2 font-bold text-secondary-foreground md:text-[27px]">
              {data.greetingName ? `${greeting()}, ${data.greetingName}` : greeting()}
            </h2>

            <p className="mt-2 text-body leading-6 text-secondary-foreground/75">
              Veja o que precisa da sua atenção hoje. Evolução patrimonial: últimos {selectedPeriod}.
            </p>
          </div>

          <div
            title="Ambiente de produção: os dados são reais"
            className="flex shrink-0 cursor-default items-center gap-2 self-start rounded-full border border-border bg-background px-4 py-2.5 text-xs font-semibold text-foreground md:self-center"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-success" />
            <span>Ambiente: Produção</span>
          </div>
        </div>
      </section>

      {/* MEU DIA — prioridades pessoais (Etapa 7a) */}
      {myDay ? <MyDay data={myDay} firstName={data.greetingName} /> : null}

      {/* TREINAMENTO DA ROLETA — acesso direto na fase de apresentação aos sócios */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="card-premium flex min-w-0 flex-col gap-4 rounded-2xl p-5 md:flex-row md:items-center md:justify-between md:p-6"
      >
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Consórcios · modo de teste</p>
          <h2 className="mt-1.5 text-h3 font-bold text-foreground">Treinamento da roleta de sorteio</h2>
          <p className="mt-1 max-w-2xl text-sm text-card-beige-muted-foreground">
            Faça um sorteio completo com um grupo fictício: selo, roleta, cotas contempladas e conferência. Nada é gravado.
          </p>
        </div>
        <Link
          href="/consorcios/motor/treinamento"
          className="inline-flex shrink-0 items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-nav-active transition-transform hover:-translate-y-0.5"
        >
          Abrir treinamento da roleta
        </Link>
      </motion.section>

      {/* CENTRO DE COMANDO — a operação da Primo Invest (Etapa 3a) */}
      <CommandCenter data={command} />

      {/* KPI GRID — relacionamento e patrimônio */}
      <section className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.kpis.map((kpi) => (
          <div key={kpi.title} className="min-w-0 h-full">
            <KpiCard
              title={kpi.title}
              value={kpi.value}
              change={kpi.change}
              delta={kpi.delta}
              icon={DASHBOARD_ICONS[kpi.icon]}
              href={kpi.href}
              animateValueWithGsap
            />
          </div>
        ))}
      </section>

      {/* MAIN ANALYTICS */}
      <section className="grid min-w-0 grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1.7fr)_minmax(380px,0.95fr)]">
        <div className="min-w-0 space-y-6">
          <WealthChart data={wealthTrend} />

          {/* Os alertas de relacionamento agora entram em "Atenção agora", no Centro de comando. */}
          <RelationshipSummary items={data.relationshipSummary} />
        </div>

        <div className="min-w-0 space-y-6">
          <AllocationChart data={data.allocationData} />
          <PipelineSummary stages={data.pipelineStages} />
          <GoalsSummary items={data.goals} />
          <RecentActivity items={data.recentActivities} />
        </div>
      </section>
    </div>
  );
}
