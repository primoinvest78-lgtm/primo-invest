import { FinanceDashboard } from "@/components/finance/finance-dashboard";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function FinanceiroPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getFinanceData(organizationId) : null;
  return (
    <FinanceShell
      active="/financeiro"
      title="Visão geral"
      description="O dinheiro da própria instituição — separado do patrimônio e dos pagamentos dos clientes. Use as segmentações e clique nos gráficos para filtrar."
      canRead={canRead}
    >
      {data ? <FinanceDashboard accounts={data.accounts} entries={data.entries} movements={data.movements} today={todayInBrasilia()} /> : null}
    </FinanceShell>
  );
}
