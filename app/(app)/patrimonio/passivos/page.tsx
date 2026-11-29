import { ReportShortcutButton } from "@/components/reports/report-shortcut-button";
import { BackLink } from "@/components/ui/back-link";
import { LiabilitiesView } from "@/components/wealth/liabilities-view";
import { NewLiabilityDialog } from "@/components/wealth/new-wealth-dialogs";
import { listClients } from "@/lib/data/clients";
import { getLiabilitiesDetail, getWealthOverview } from "@/lib/data/wealth";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function PassivosPage() {
  const { organizationId, role } = await requireActiveMembership();
  const [liabilities, overview, clients] = await Promise.all([
    getLiabilitiesDetail(organizationId),
    getWealthOverview(organizationId),
    listClients(organizationId),
  ]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Patrimônio</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">
            Passivos
          </h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            {liabilities.length} {liabilities.length === 1 ? "passivo" : "passivos"} registrados —
            impacto direto no patrimônio líquido consolidado.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {role !== "viewer" ? <NewLiabilityDialog clients={clients.map((c) => ({ id: c.id, fullName: c.fullName }))} /> : null}
          <ReportShortcutButton type="patrimonial" label="Relatório patrimonial" />
          <BackLink href="/patrimonio" label="Voltar a Patrimônio" />
        </div>
      </section>

      {liabilities.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhum passivo registrado. Use o botão verde “Novo passivo” no topo.
          </p>
        </div>
      ) : (
        <LiabilitiesView
          liabilities={liabilities}
          clients={clients.map((c) => ({ id: c.id, fullName: c.fullName }))}
          netWorth={overview.netWorth}
        />
      )}
    </div>
  );
}
