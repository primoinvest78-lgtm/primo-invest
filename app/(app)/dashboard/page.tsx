import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { getCommandCenterData } from "@/lib/data/command-center";
import { getDashboardData } from "@/lib/data/dashboard";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function DashboardPage() {
  const { organizationId, fullName, permissions } = await requireActiveMembership();
  const data = await getDashboardData(organizationId, fullName);
  // Centro de comando (Etapa 3a): a operação no Painel, com os mesmos leitores dos módulos.
  const command = await getCommandCenterData(organizationId, permissions, data.attentionItems);

  return <DashboardOverview data={data} command={command} />;
}
