import { AdministratorsView } from "@/components/credit-letters/administrators/administrators-view";
import { BackLink } from "@/components/ui/back-link";
import { getAdministrators } from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function AdministradorasPage() {
  const { organizationId, role } = await requireActiveMembership();
  const administrators = await getAdministrators(organizationId);
  const active = administrators.filter((a) => a.status === "ACTIVE").length;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Administradoras</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Instituições que administram os grupos de consórcio — {active} {active === 1 ? "ativa" : "ativas"}. Administradora
            desativada continua nas cartas antigas, mas não aparece em novas operações.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>
      <AdministratorsView administrators={administrators} canEdit={role !== "viewer"} />
    </div>
  );
}
