import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { getCommandCenterData } from "@/lib/data/command-center";
import { getDashboardData } from "@/lib/data/dashboard";
import { getMyDay } from "@/lib/data/my-day";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function DashboardPage() {
  const { organizationId, fullName, permissions, userId, role } = await requireActiveMembership();
  const data = await getDashboardData(organizationId, fullName);
  // Centro de comando (Etapa 3a): a operação no Painel, com os mesmos leitores dos módulos.
  const command = await getCommandCenterData(organizationId, permissions, data.attentionItems);

  // Etapa 7a: prioridades pessoais (falha aqui não derruba o Painel).
  const myDay = await getMyDay(organizationId, userId, role).catch((e) => {
    console.error("[meu dia] falhou:", e);
    return null;
  });

  return <DashboardOverview data={data} command={command} myDay={myDay} />;
}
