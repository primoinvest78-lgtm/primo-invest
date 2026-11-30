import { PerformanceShell } from "@/components/commercial/performance-shell";
import { TargetsView } from "@/components/commercial/targets-view";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getSalesTargets } from "@/lib/data/commercial-performance";
import { getTeamDirectory } from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function MetasComerciaisPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const [team, targets] = await Promise.all([getTeamDirectory(organizationId), getSalesTargets(organizationId)]);
  return (
    <PerformanceShell
      active="/desempenho/metas"
      title="Metas da equipe"
      description="Meta mensal de cada pessoa: crédito a vender e número de operações de carta. O painel compara o realizado com estas metas."
    >
      <TargetsView team={team} targets={targets} today={todayInBrasilia()} canEdit={can(permissions, PERMISSION.commercialTargets)} />
    </PerformanceShell>
  );
}
