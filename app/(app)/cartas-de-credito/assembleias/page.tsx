import { CalendarClock, ExternalLink } from "lucide-react";
import Link from "next/link";

import { BackLink } from "@/components/ui/back-link";
import { LOTTERY_STATUS_LABEL } from "@/lib/consortium-engine/labels";
import { ASSEMBLY_STATUS_LABEL } from "@/lib/consortium-engine/state-machine";
import { getAssemblyTracking, type AssemblyTrackingRow } from "@/lib/data/credit-letter-contemplations";
import { requireActiveMembership } from "@/lib/supabase/session";
import { formatDate, formatDateTime } from "@/lib/utils/format";

function ResultLine({ a }: { a: AssemblyTrackingRow }) {
  if (!a.lottery) return <span className="text-card-beige-muted-foreground">Resultado ainda não informado</span>;
  const official = a.lottery.verification === "VERIFIED";
  return (
    <span>
      {a.lottery.source} · concurso {a.lottery.contest} ·{" "}
      <strong className={official ? "text-success" : "text-foreground"}>{LOTTERY_STATUS_LABEL[a.lottery.verification] ?? a.lottery.verification}</strong>
      {a.lottery.origin === "AUTOMATED_FETCH" ? ` · coletado da fonte oficial${a.lottery.retrievedAt ? ` em ${formatDateTime(a.lottery.retrievedAt)}` : ""}` : " · informado manualmente"}
      {a.lottery.hasEvidence ? " · com documento" : a.lottery.origin === "AUTOMATED_FETCH" ? "" : " · sem documento"}
    </span>
  );
}

function AssemblyCard({ a, highlight }: { a: AssemblyTrackingRow; highlight?: string }) {
  return (
    <li className={`card-premium rounded-2xl p-5 ${highlight ? "border-primary/60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {highlight ? <p className="text-[10px] font-bold uppercase text-primary">{highlight}</p> : null}
          <p className="text-sm font-bold text-foreground">Assembleia {a.assemblyNumber} · {formatDate(a.assemblyDate)}</p>
          <p className="text-xs text-card-beige-muted-foreground">{a.administratorName} · Grupo {a.groupCode}</p>
        </div>
        <span className="rounded-full border border-black/15 px-2.5 py-0.5 text-[11px] font-bold text-foreground">{ASSEMBLY_STATUS_LABEL[a.status] ?? a.status}</span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Total de cotas", a.totalQuotas],
          ["Aptas pelo cadastro", a.apparentlyEligible],
          ["Inadimplentes", a.delinquentQuotas],
          ["Contempladas por sorteio", a.drawContemplations],
          ["Contempladas por lance", a.bidContemplations],
          ["Conferidas", a.homologatedContemplations],
        ].map(([label, value]) => (
          <div key={label as string}>
            <dt className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-3 text-xs text-foreground">
        <ResultLine a={a} />
        <Link href={`/consorcios/motor/assembleias/${a.id}`} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
          <ExternalLink className="h-3.5 w-3.5" /> Abrir no conferência de apuração
        </Link>
      </div>
    </li>
  );
}

export default async function AssembleiasPage() {
  const { organizationId } = await requireActiveMembership();
  const { assemblies, next, last } = await getAssemblyTracking(organizationId);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Assembleias</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Assembleias dos grupos acompanhados, com o resultado e a origem de cada informação. As assembleias são preparadas e apuradas no
            conferência de apuração — esta página só acompanha. Resultado sem verificação nunca aparece como oficial.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>

      {assemblies.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <CalendarClock className="mx-auto mb-2 h-6 w-6 text-card-beige-muted-foreground" />
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhuma assembleia cadastrada. Cadastre o grupo e a assembleia no{" "}
            <Link href="/consorcios/motor" className="font-semibold text-accent hover:underline">conferência de apuração</Link>.
          </p>
        </div>
      ) : (
        <>
          <ul className="grid gap-3 lg:grid-cols-2">
            {next ? <AssemblyCard a={next} highlight="Próxima assembleia" /> : null}
            {last ? <AssemblyCard a={last} highlight="Última assembleia" /> : null}
          </ul>
          <section className="space-y-3">
            <h2 className="text-h2 font-bold text-foreground">Todas as assembleias ({assemblies.length})</h2>
            <ul className="space-y-3">
              {assemblies.map((a) => <AssemblyCard key={a.id} a={a} />)}
            </ul>
          </section>
        </>
      )}
      <p className="text-[11px] text-card-beige-muted-foreground">
        &ldquo;Aptas pelo cadastro&rdquo; conta as cotas ativas, em dia e ainda não contempladas. A elegibilidade que vale para a apuração é a congelada
        no motor, na etapa de elegibilidade da assembleia.
      </p>
    </div>
  );
}
