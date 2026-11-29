import { BackButton } from "@/components/ui/back-button";
import { ReportShortcutButton } from "@/components/reports/report-shortcut-button";
import { LeadsView } from "@/components/leads/leads-view";
import { NewLeadDialog } from "@/components/leads/new-lead-dialog";
import { getTeamDirectory } from "@/lib/data/credit-letters";
import { listLeads } from "@/lib/data/leads";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function LeadsPage() {
  const { organizationId, role } = await requireActiveMembership();
  const [leads, team] = await Promise.all([listLeads(organizationId), getTeamDirectory(organizationId)]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <BackButton className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-secondary-foreground/60 transition-colors hover:text-primary" />
          <p className="text-label font-bold uppercase text-primary">Aquisição</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">
            Leads
          </h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Esteira de captação — {leads.length} {leads.length === 1 ? "lead" : "leads"}.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {role !== "viewer" ? <NewLeadDialog team={team} /> : null}
          <ReportShortcutButton type="operacional" label="Relatório operacional" />
        </div>
      </section>

      <LeadsView leads={leads} />
    </div>
  );
}
