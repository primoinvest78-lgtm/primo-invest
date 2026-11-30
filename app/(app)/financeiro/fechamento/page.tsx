import { ClosingView } from "@/components/finance/closing-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceClosures, getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function FechamentoPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const [data, closures] = canRead ? await Promise.all([getFinanceData(organizationId), getFinanceClosures(organizationId)]) : [null, []];
  return (
    <FinanceShell
      active="/financeiro/fechamento"
      title="Fechamento do mês"
      description="Confira as pendências contábeis do mês, veja o retrato dos números e feche: o que já aconteceu no mês fica travado. Reabrir só com motivo."
      canRead={canRead}
    >
      {data ? (
        <ClosingView
          accounts={data.accounts}
          entries={data.entries}
          movements={data.movements}
          closures={closures}
          today={todayInBrasilia()}
          canClose={can(permissions, PERMISSION.financeClose)}
        />
      ) : null}
    </FinanceShell>
  );
}
