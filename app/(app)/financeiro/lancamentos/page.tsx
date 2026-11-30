import { EntriesView } from "@/components/finance/entries-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function LancamentosPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getFinanceData(organizationId) : null;
  return (
    <FinanceShell
      active="/financeiro/lancamentos"
      title="Lançamentos"
      description="Tudo o que a Primo Invest tem a pagar e a receber. Pagamentos podem ser parciais; para desfazer, estorne com motivo. Nada é apagado."
      canRead={canRead}
    >
      {data ? (
        <EntriesView
          entries={data.entries}
          movements={data.movements}
          categories={data.categories}
          accounts={data.accounts}
          costCenters={data.costCenters}
          today={todayInBrasilia()}
          canWrite={can(permissions, PERMISSION.financeWrite)}
          organizationId={organizationId}
        />
      ) : null}
    </FinanceShell>
  );
}
