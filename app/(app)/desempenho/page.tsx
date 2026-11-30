import { PerformanceShell } from "@/components/commercial/performance-shell";
import { PerformanceView } from "@/components/commercial/performance-view";
import { getCommercialPerformance } from "@/lib/data/commercial-performance";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function DesempenhoPage() {
  const { organizationId } = await requireActiveMembership();
  const { data, team, months, today } = await getCommercialPerformance(organizationId);
  return (
    <PerformanceShell
      active="/desempenho"
      title="Desempenho comercial"
      description="Crédito vendido × meta, propostas, conversão, tempo de venda e funil — da equipe toda ou de cada pessoa. Clique num mês do gráfico ou num nome do ranking para filtrar."
    >
      <PerformanceView data={data} team={team} months={months} today={today} />
    </PerformanceShell>
  );
}
