import Link from "next/link";

import { JourneySteps } from "@/components/credit-letters/contemplation/journey-steps";
import { BackLink } from "@/components/ui/back-link";
import { CONTEMPLATION_METHOD_LABEL as ENGINE_METHOD_LABEL, CONTEMPLATION_STATUS_LABEL as ENGINE_STATUS_LABEL } from "@/lib/consortium-engine/labels";
import { getContemplationTracking } from "@/lib/data/credit-letter-contemplations";
import { requireActiveMembership } from "@/lib/supabase/session";
import { CONTEMPLATION_METHOD_LABEL, CONTEMPLATION_STATUS_LABEL, labelOf } from "@/lib/utils/credit-letter-labels";
import { formatDate } from "@/lib/utils/format";

export default async function ContemplacoesPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const { organizationId } = await requireActiveMembership();
  const rows = (await getContemplationTracking(organizationId)).filter((r) => r.letter.isCurrent);
  const contemplated = rows.filter((r) => r.journey.contemplated);
  const notContemplated = rows.length - contemplated.length;
  const showAll = ver === "todas";
  const list = showAll ? rows : contemplated;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Contemplações</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Situação de cada carta, do resultado publicado ao crédito utilizado. Cada etapa mostra de onde veio a informação — apuração do
            motor da Primo Invest (conferência) ou documento da administradora. Nenhuma data de contemplação é prometida.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Link href="/cartas-de-credito/contemplacoes" className={`rounded-full border px-3 py-1.5 font-semibold ${!showAll ? "border-primary bg-primary text-primary-foreground" : "border-black/15 text-foreground"}`}>
          Contempladas ({contemplated.length})
        </Link>
        <Link href="/cartas-de-credito/contemplacoes?ver=todas" className={`rounded-full border px-3 py-1.5 font-semibold ${showAll ? "border-primary bg-primary text-primary-foreground" : "border-black/15 text-foreground"}`}>
          Todas as cartas ({rows.length}) · {notContemplated} não contempladas
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhuma contemplação registrada. Elas aparecem aqui quando o conferência de apuração identifica uma cota da carteira, ou quando uma
            cota contemplada adquirida é cadastrada com os dados da administradora.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map(({ letter, journey, engine, documented, creditOperationId }) => (
            <li key={letter.id} className="card-premium rounded-2xl p-5">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link href={`/cartas-de-credito/carteira/${letter.id}?aba=contemplacao`} className="text-sm font-bold text-foreground hover:text-primary">
                    {letter.clientName ?? "Sem cliente"}
                  </Link>
                  <p className="text-xs text-card-beige-muted-foreground">
                    {letter.administratorName ?? "—"}{letter.groupNumber ? ` · Grupo ${letter.groupNumber}` : ""}{letter.quotaNumber ? ` · Cota ${letter.quotaNumber}` : ""}
                  </p>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${journey.divergent ? "border-destructive/40 bg-destructive/10 text-foreground" : "border-black/15 text-foreground"}`}>
                  {journey.summary}
                </span>
              </div>
              <JourneySteps journey={journey} compact />
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-card-beige-muted-foreground">
                <span>Origem: <strong className="text-foreground">{journey.origin}</strong></span>
                {engine ? (
                  <span>
                    Motor: assembleia {engine.assemblyNumber ?? "—"}{engine.assemblyDate ? ` de ${formatDate(engine.assemblyDate)}` : ""} · grupo {engine.groupCode} ·{" "}
                    {ENGINE_METHOD_LABEL[engine.method] ?? engine.method} · {ENGINE_STATUS_LABEL[engine.status] ?? engine.status} ·{" "}
                    <Link href={`/consorcios/motor/assembleias/${engine.assemblyId}`} className="font-semibold text-accent hover:underline">abrir no motor</Link>
                  </span>
                ) : null}
                {documented ? (
                  <span>
                    Administradora: {formatDate(documented.contemplationDate)} · {labelOf(CONTEMPLATION_METHOD_LABEL, documented.method)}
                    {documented.assemblyNumber ? ` · assembleia ${documented.assemblyNumber}` : ""} · {labelOf(CONTEMPLATION_STATUS_LABEL, documented.status)} ·{" "}
                    <Link href={`/cartas-de-credito/documentos?carta=${letter.id}`} className="font-semibold text-accent hover:underline">evidências</Link>
                  </span>
                ) : null}
                {creditOperationId ? (
                  <Link href={`/cartas-de-credito/pos-contemplacao/${creditOperationId}`} className="font-semibold text-accent hover:underline">Acompanhamento do crédito</Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
