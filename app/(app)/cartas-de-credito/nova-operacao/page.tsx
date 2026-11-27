import { NewOperationWizard } from "@/components/credit-letters/new-operation/new-operation-wizard";
import { BackLink } from "@/components/ui/back-link";
import { getNewOperationOptions } from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function NovaOperacaoPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const { cliente } = await searchParams;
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
        <NewOperationForm organizationId={organizationId} initialClientId={cliente ?? null} />
      )}
    </div>
  );
}

async function NewOperationForm({ organizationId, initialClientId }: { organizationId: string; initialClientId: string | null }) {
  const { clients, administrators, team } = await getNewOperationOptions(organizationId);
  return (
    <NewOperationWizard
      clients={clients}
      administrators={administrators}
      team={team}
      today={todayInBrasilia()}
      initialClientId={clients.some((c) => c.id === initialClientId) ? initialClientId : null}
    />
  );
}
