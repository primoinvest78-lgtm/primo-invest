import { FinanceShell } from "@/components/finance/finance-shell";
import { ReportsHub } from "@/components/finance/reports-hub";
import { ResultView } from "@/components/finance/result-view";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function ResultadoPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getFinanceData(organizationId) : null;
  return (
    <FinanceShell
      active="/financeiro/resultado"
      title="Resultado e relatórios"
      description="Resultado gerencial do ano por categoria, fluxo de caixa mês a mês e os 12 relatórios gerenciais para baixar (planilha) — prontos para o contador."
      canRead={canRead}
    >
      {data ? (
        <div className="space-y-5">
          <ReportsHub accounts={data.accounts} categories={data.categories} costCenters={data.costCenters} entries={data.entries} movements={data.movements} today={todayInBrasilia()} />
          <ResultView accounts={data.accounts} categories={data.categories} entries={data.entries} movements={data.movements} today={todayInBrasilia()} />
        </div>
      ) : null}
    </FinanceShell>
  );
}
