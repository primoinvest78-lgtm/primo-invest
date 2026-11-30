import { AccountsView } from "@/components/finance/accounts-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function ContasFinanceiroPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getFinanceData(organizationId) : null;
  return (
    <FinanceShell active="/financeiro/contas" title="Contas" description="Banco, caixa e aplicações da Primo Invest: saldo de hoje, entradas e saídas do mês e transferências entre contas." canRead={canRead}>
      {data ? <AccountsView accounts={data.accounts} movements={data.movements} today={todayInBrasilia()} canWrite={can(permissions, PERMISSION.financeWrite)} /> : null}
    </FinanceShell>
  );
}
