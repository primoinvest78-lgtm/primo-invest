import { FilePlus2, UserPlus } from "lucide-react";
import Link from "next/link";

import { PortfolioView } from "@/components/credit-letters/portfolio/portfolio-view";
import { BackLink } from "@/components/ui/back-link";
import { getCreditLetterPortfolio } from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function CarteiraDeCartasPage() {
  const { organizationId, role } = await requireActiveMembership();
  const { letters, team } = await getCreditLetterPortfolio(organizationId);
  const current = letters.filter((l) => l.isCurrent).length;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Carteira de Cartas</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Cartas de crédito e cotas dos clientes — {current} {current === 1 ? "vigente" : "vigentes"}
            {letters.length > current ? ` e ${letters.length - current} transferidas ou canceladas` : ""}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {role !== "viewer" ? (
            <Link
              href="/cartas-de-credito/novo-cliente"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-card transition-transform hover:-translate-y-0.5"
            >
              <UserPlus className="h-4 w-4" /> Cadastrar cliente
            </Link>
          ) : null}
          {role !== "viewer" ? (
            <Link
              href="/cartas-de-credito/nova-operacao"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-card transition-transform hover:-translate-y-0.5"
            >
              <FilePlus2 className="h-4 w-4" /> Nova operação
            </Link>
          ) : null}
          <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
        </div>
      </section>

      {letters.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhuma carta cadastrada. Os contratos cadastrados em Consórcios aparecem aqui automaticamente.
          </p>
        </div>
      ) : (
        <PortfolioView letters={letters} team={team} canEdit={role !== "viewer"} />
      )}
    </div>
  );
}
