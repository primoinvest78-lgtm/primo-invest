import Link from "next/link";

import { AttentionList } from "@/components/credit-letters/overview/attention-list";
import { OverviewCharts } from "@/components/credit-letters/overview/overview-charts";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { getCreditLettersOverview } from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";
import { contractStatusLabel } from "@/lib/utils/consortium-helpers";
import { formatCurrencyBRL } from "@/lib/utils/format";

const NAV_LINK =
  "rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-card transition-all hover:-translate-y-0.5 hover:bg-primary/90";

function Indicator({ label, value, hint, href }: { label: string; value: string; hint?: string; href: string }) {
  return (
    <Link href={href} className="card-premium block rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/70">
      <p className="line-clamp-2 break-words text-label font-bold uppercase text-card-beige-muted-foreground">{label}</p>
      <p className="mt-2 line-clamp-2 break-words text-lg font-bold text-foreground">
        <AnimatedNumber value={value} />
      </p>
      {hint ? <p className="mt-1 line-clamp-2 break-words text-[11px] text-card-beige-muted-foreground">{hint}</p> : null}
    </Link>
  );
}

export default async function CartasDeCreditoPage() {
  const { organizationId } = await requireActiveMembership();
  const { totals, attention, charts } = await getCreditLettersOverview(organizationId, contractStatusLabel);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Visão geral</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            {totals.letters} {totals.letters === 1 ? "carta vigente" : "cartas vigentes"} de {totals.clients}{" "}
            {totals.clients === 1 ? "cliente" : "clientes"}. Números calculados a partir dos registros do sistema.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/cartas-de-credito/novo-cliente" className="rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-card transition-transform hover:-translate-y-0.5">Cadastrar cliente</Link>
          <Link href="/cartas-de-credito/nova-operacao" className="rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-card transition-transform hover:-translate-y-0.5">Nova operação</Link>
          <Link href="/cartas-de-credito/carteira" className={NAV_LINK}>Carteira de Cartas</Link>
          <Link href="/cartas-de-credito/extratos" className={NAV_LINK}>Extratos e Valores</Link>
          <Link href="/cartas-de-credito/documentos" className={NAV_LINK}>Documentos</Link>
          <Link href="/cartas-de-credito/transferencias" className={NAV_LINK}>Transferências</Link>
          <Link href="/cartas-de-credito/administradoras" className={NAV_LINK}>Administradoras</Link>
          <Link href="/cartas-de-credito/grupos" className={NAV_LINK}>Grupos e Cotas</Link>
          <Link href="/cartas-de-credito/assembleias" className={NAV_LINK}>Assembleias</Link>
          <Link href="/cartas-de-credito/contemplacoes" className={NAV_LINK}>Contemplações</Link>
          <Link href="/cartas-de-credito/pos-contemplacao" className={NAV_LINK}>Pós-Contemplação</Link>
          <Link href="/cartas-de-credito/area-do-cliente" className={NAV_LINK}>Área do Cliente</Link>
          <Link href="/cartas-de-credito/historico" className={NAV_LINK}>Histórico e Auditoria</Link>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <Indicator label="Cartas vigentes" value={String(totals.letters)} hint={`${totals.clients} clientes com cartas`} href="/cartas-de-credito/carteira" />
        <Indicator label="Crédito contratado" value={formatCurrencyBRL(totals.contractedCredit)} href="/cartas-de-credito/carteira" />
        <Indicator
          label="Valor atualizado"
          value={formatCurrencyBRL(totals.updatedCredit)}
          hint={`${totals.updatedCreditCoverage} de ${totals.letters} com extrato`}
          href="/cartas-de-credito/extratos"
        />
        <Indicator label="Contempladas" value={String(totals.contemplated)} hint={`${totals.notContemplated} não contempladas`} href="/cartas-de-credito/contemplacoes" />
        <Indicator
          label="Créditos em análise"
          value={String(totals.creditInAnalysis)}
          hint={`${totals.creditReleased} liberados · ${totals.creditUsed} utilizados`}
          href="/cartas-de-credito/pos-contemplacao"
        />
        <Indicator label="Transferências pendentes" value={String(totals.transfersPending)} href="/cartas-de-credito/transferencias" />
        <Indicator label="Documentação incompleta" value={String(totals.documentationIncomplete)} href="/cartas-de-credito/documentos" />
      </div>

      <AttentionList items={attention} />

      <OverviewCharts
        byCategory={charts.byCategory}
        byAdministrator={charts.byAdministrator}
        byStatus={charts.byStatus}
        contemplated={totals.contemplated}
        notContemplated={totals.notContemplated}
      />
    </div>
  );
}
