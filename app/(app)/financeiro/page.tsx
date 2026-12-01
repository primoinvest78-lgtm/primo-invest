import { FinanceDashboard } from "@/components/finance/finance-dashboard";
import { FinanceShell } from "@/components/finance/finance-shell";
import { SamplesPanel } from "@/components/finance/samples-panel";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function FinanceiroPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const canWrite = can(permissions, PERMISSION.financeWrite);
  const data = canRead ? await getFinanceData(organizationId) : null;
  const sampleCount = data ? data.entries.filter((e) => e.isSample).length : 0;
  const hasCostSamples = data ? data.entries.some((e) => e.isSample && e.description.includes("(exemplo de custo)")) : false;
  return (
    <FinanceShell
      active="/financeiro"
      title="Visão geral"
      description="O dinheiro da própria instituição — separado do patrimônio e dos pagamentos dos clientes. Clique nos cartões para ver os lançamentos e nos gráficos para filtrar."
      canRead={canRead}
    >
      {data ? (
        <div className="space-y-5">
          {canWrite ? <SamplesPanel hasSamples={sampleCount > 0} sampleCount={sampleCount} hasCostSamples={hasCostSamples} /> : null}
          <FinanceDashboard accounts={data.accounts} categories={data.categories} entries={data.entries} movements={data.movements} today={todayInBrasilia()} />
        </div>
      ) : null}
    </FinanceShell>
  );
}
