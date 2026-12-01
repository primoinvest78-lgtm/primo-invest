import { BudgetView } from "@/components/finance/budget-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function OrcamentoPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getFinanceData(organizationId) : null;
  return (
    <FinanceShell
      active="/financeiro/orcamento"
      title="Orçamento e planejamento"
      description="Quanto a Primo Invest pretende gastar por mês em cada categoria e em cada área, e quanto já usou: orçado, utilizado, restante, percentual consumido e projeção até o fim do mês."
      canRead={canRead}
    >
      {data ? <BudgetView categories={data.categories} costCenters={data.costCenters} entries={data.entries} movements={data.movements} today={todayInBrasilia()} canWrite={can(permissions, PERMISSION.financeWrite)} /> : null}
    </FinanceShell>
  );
}
