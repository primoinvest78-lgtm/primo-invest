import { FilePlus2, WalletCards } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { OpportunityProfileView } from "@/components/opportunities/opportunity-profile";
import { ProposalsSection } from "@/components/opportunities/proposals-section";
import { getAdministrators } from "@/lib/data/credit-letters";
import { getOpportunityProposals } from "@/lib/data/credit-proposals";
import { BackLink } from "@/components/ui/back-link";
import { ShareButton } from "@/components/shared/share-button";
import { buildOpportunityShareContent } from "@/lib/share/builders/records";
import { getClientSummaryForOpportunity, getOpportunityProfile } from "@/lib/data/opportunities";
import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";
import { contractStatusLabel } from "@/lib/utils/consortium-helpers";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

export default async function OpportunityProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { organizationId, role, fullName } = await requireActiveMembership();
  const opportunity = await getOpportunityProfile(organizationId, id);

  if (!opportunity) {
    notFound();
  }

  const supabase = await createClient();
  const { data: stages } = await supabase
    .from("opportunity_stages")
    .select("id, stage_key")
    .eq("organization_id", organizationId);

  const wonStageId = stages?.find((s) => s.stage_key === "ganha")?.id ?? opportunity.stage_id;
  const lostStageId = stages?.find((s) => s.stage_key === "perdida")?.id ?? opportunity.stage_id;

  // Etapa 3c: operações de carta que nasceram desta oportunidade.
  const { data: operations } = await supabase
    .from("consortium_contracts")
    .select("id, administrator_name, contract_number, credit_amount, status, created_at")
    .eq("organization_id", organizationId)
    .eq("origin_opportunity_id", id)
    .order("created_at", { ascending: false });
  const canCreateOperation = role !== "viewer" && Boolean(opportunity.client) && opportunity.status !== "lost";

  // Etapa 5a: propostas da oportunidade, administradoras ativas e contato do cliente (para o Compartilhar).
  const [proposals, administrators, clientContact] = await Promise.all([
    getOpportunityProposals(organizationId, id),
    getAdministrators(organizationId),
    opportunity.client
      ? supabase.from("clients").select("id, full_name, email, phone").eq("id", opportunity.client.id).maybeSingle().then((r) => r.data)
      : Promise.resolve(null),
  ]);

  const clientSummary = opportunity.client
    ? await getClientSummaryForOpportunity(organizationId, opportunity.client.id, opportunity.id)
    : null;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Oportunidade</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">
            {opportunity.title}
          </h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            {opportunity.assigned_advisor?.full_name
              ? `Assessor responsável: ${opportunity.assigned_advisor.full_name}`
              : "Sem assessor vinculado"}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-3 md:items-end">
          <BackLink href="/oportunidades" label="Voltar a Oportunidades" />
          <ShareButton
            content={buildOpportunityShareContent(opportunity)}
            suggestedRecipient={clientContact ? { kind: "cliente", clientId: clientContact.id, name: clientContact.full_name, phone: clientContact.phone, email: clientContact.email } : null}
            senderName={fullName}
          />
          {canCreateOperation ? (
            <Link
              href={`/cartas-de-credito/nova-operacao?oportunidade=${opportunity.id}`}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl"
            >
              <FilePlus2 className="h-4 w-4" />
              Criar operação de carta
            </Link>
          ) : null}
        </div>
      </section>

      {operations && operations.length > 0 ? (
        <section className="card-premium rounded-2xl p-5 animate-in fade-in slide-in-from-bottom-2 duration-500 md:p-6">
          <h2 className="flex items-center gap-2 text-h2 font-bold text-foreground">
            <WalletCards className="h-5 w-5 text-primary" />
            {operations.length === 1 ? "Operação criada" : "Operações criadas"} a partir desta oportunidade
          </h2>
          <ul className="mt-3 space-y-2">
            {operations.map((op) => (
              <li key={op.id}>
                <Link
                  href={`/cartas-de-credito/carteira/${op.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-black/5 px-3.5 py-2.5 text-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40"
                >
                  <span className="font-semibold text-foreground">
                    {op.administrator_name ?? "Consórcio"}
                    {op.contract_number ? ` · ${op.contract_number}` : ""}
                  </span>
                  <span className="text-xs text-card-beige-muted-foreground">
                    {formatCurrencyBRL(op.credit_amount)} · {contractStatusLabel(op.status)} · desde {formatDate(op.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {opportunity.client ? (
        <ProposalsSection
          opportunityId={opportunity.id}
          opportunityTitle={opportunity.title}
          proposals={proposals}
          administrators={administrators.filter((a) => a.status === "ACTIVE").map((a) => ({ id: a.id, name: a.name }))}
          defaultCredit={opportunity.estimated_value}
          canEdit={role !== "viewer" && opportunity.status !== "lost"}
          canCreateOperation={canCreateOperation}
          recipient={clientContact ? { kind: "cliente", clientId: clientContact.id, name: clientContact.full_name, phone: clientContact.phone, email: clientContact.email } : null}
          senderName={fullName}
        />
      ) : (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-body-sm text-card-beige-muted-foreground">
          Para simular e gerar proposta de carta, vincule um cliente a esta oportunidade.
        </p>
      )}

      <OpportunityProfileView
        opportunity={opportunity}
        wonStageId={wonStageId}
        lostStageId={lostStageId}
        clientSummary={clientSummary}
      />
    </div>
  );
}
