import { NewOperationWizard, type OpportunityOrigin, type ProposalOrigin } from "@/components/credit-letters/new-operation/new-operation-wizard";
import { getProposal } from "@/lib/data/credit-proposals";
import { BackLink } from "@/components/ui/back-link";
import { getNewOperationOptions } from "@/lib/data/credit-letters";
import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function NovaOperacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string; oportunidade?: string; proposta?: string }>;
}) {
  const { cliente, oportunidade, proposta } = await searchParams;
  const { organizationId, role } = await requireActiveMembership();

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Nova Operação</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Cadastro da carta de crédito ou cota em etapas curtas: cliente, tipo da operação, administradora, carta e — para cota
            contemplada — os dados da contemplação.
          </p>
        </div>
        <BackLink href="/cartas-de-credito/carteira" label="Voltar à Carteira de Cartas" />
      </section>

      {role === "viewer" ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body-sm text-card-beige-muted-foreground">Seu perfil é somente leitura: não é possível cadastrar operações.</p>
        </div>
      ) : (
        <NewOperationForm organizationId={organizationId} initialClientId={cliente ?? null} opportunityId={oportunidade ?? null} proposalId={proposta ?? null} />
      )}
    </div>
  );
}

/** Etapa 3c: dados da oportunidade de origem (perdida ou de outra instituição não vale). */
async function loadOpportunityOrigin(organizationId: string, id: string | null): Promise<OpportunityOrigin | null> {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("opportunities")
    .select("id, title, client_id, estimated_value, assigned_advisor_id, status")
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (!data || !data.client_id || data.status === "lost") return null;
  return {
    id: data.id,
    title: data.title,
    clientId: data.client_id,
    estimatedValue: data.estimated_value === null ? null : Number(data.estimated_value),
    responsibleId: data.assigned_advisor_id,
    status: data.status,
  };
}

async function NewOperationForm({
  organizationId,
  initialClientId,
  opportunityId,
  proposalId,
}: {
  organizationId: string;
  initialClientId: string | null;
  opportunityId: string | null;
  proposalId: string | null;
}) {
  const [{ clients, administrators, team }, origin, proposal] = await Promise.all([
    getNewOperationOptions(organizationId),
    loadOpportunityOrigin(organizationId, opportunityId),
    proposalId ? getProposal(organizationId, proposalId) : Promise.resolve(null),
  ]);
  // Etapa 5a: só proposta ACEITA, sem operação, da mesma oportunidade.
  const fromProposal: ProposalOrigin | null =
    proposal && proposal.status === "accepted" && !proposal.contractId && (!origin || proposal.opportunityId === origin.id)
      ? {
          id: proposal.id,
          number: proposal.number,
          clientId: proposal.clientId,
          administratorId: proposal.administratorId,
          consortiumType: proposal.consortiumType,
          creditAmount: proposal.creditAmount,
          termMonths: proposal.termMonths,
          installmentAmount: proposal.installmentAmount,
          adjustmentIndex: proposal.adjustmentIndex,
        }
      : null;
  return (
    <NewOperationWizard
      clients={clients}
      administrators={administrators}
      team={team}
      today={todayInBrasilia()}
      initialClientId={clients.some((c) => c.id === initialClientId) ? initialClientId : null}
      fromOpportunity={origin && clients.some((c) => c.id === origin.clientId) ? origin : null}
      fromProposal={fromProposal}
    />
  );
}
