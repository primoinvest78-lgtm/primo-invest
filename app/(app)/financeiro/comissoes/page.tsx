import { CommissionsView } from "@/components/finance/commissions-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getCommissionData } from "@/lib/data/commissions";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function ComissoesPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getCommissionData(organizationId) : null;
  return (
    <FinanceShell
      active="/financeiro/comissoes"
      title="Comissões da equipe"
      description="Calcule pelas regras, aprove (vira despesa no Financeiro) e pague dando baixa no lançamento. Nada é apagado."
      canRead={canRead}
    >
      {data ? (
        <CommissionsView
          commissions={data.commissions}
          accounts={data.accounts}
          waiting={data.waiting}
          withoutResponsible={data.withoutResponsible}
          rulesCount={data.rules.filter((r) => r.isActive).length}
          today={todayInBrasilia()}
          canWrite={can(permissions, PERMISSION.financeWrite)}
        />
      ) : null}
    </FinanceShell>
  );
}
