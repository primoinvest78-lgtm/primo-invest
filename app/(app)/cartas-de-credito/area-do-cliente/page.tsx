import { ClientAccessView } from "@/components/credit-letters/client-access/client-access-view";
import { SubmissionsReview } from "@/components/credit-letters/client-access/submissions-review";
import { BackLink } from "@/components/ui/back-link";
import { getClientSubmissions, getPortalAccessList } from "@/lib/data/client-portal";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function AreaDoClientePage() {
  const { organizationId, permissions, role } = await requireActiveMembership();
  const [rows, submissions] = await Promise.all([getPortalAccessList(organizationId), getClientSubmissions(organizationId)]);
  const canManage = can(permissions, PERMISSION.clientPortalWrite);
  const active = rows.filter((r) => r.access?.status === "ACTIVE").length;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Área do Cliente</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Libere para o cliente o acesso às cartas dele: situação, valores, parcelas, contemplação e os documentos marcados como
            &ldquo;Liberar ao cliente&rdquo;. Ele não vê nada da equipe nem de outros clientes. {active} acesso(s) ativo(s).
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>
      {!canManage ? (
        <p className="text-xs text-card-beige-muted-foreground">Só administrador ou gestor libera, suspende ou reativa o acesso.</p>
      ) : null}
      <SubmissionsReview items={submissions} canReview={role !== "viewer"} />
      <ClientAccessView rows={rows} canManage={canManage} />
    </div>
  );
}
