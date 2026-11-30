import { CashFlowView } from "@/components/finance/cash-flow-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function FluxoDeCaixaPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getFinanceData(organizationId) : null;
  return (
    <FinanceShell
      active="/financeiro/fluxo-de-caixa"
      title="Fluxo de caixa"
      description="Entradas, saídas e saldo em ordem de data. Veja o que já aconteceu, o que está previsto ou os dois juntos."
      canRead={canRead}
    >
      {data ? (
        <CashFlowView accounts={data.accounts} categories={data.categories} entries={data.entries} movements={data.movements} today={todayInBrasilia()} />
      ) : null}
    </FinanceShell>
  );
}
