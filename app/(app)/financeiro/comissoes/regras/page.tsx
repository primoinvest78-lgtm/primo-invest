import { CommissionRulesView } from "@/components/finance/commission-rules-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getCommissionData } from "@/lib/data/commissions";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function RegrasComissaoPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getCommissionData(organizationId) : null;
  return (
    <FinanceShell
      active="/financeiro/comissoes/regras"
      title="Regras de comissão"
      description="Quanto cada pessoa, perfil ou a equipe recebe por operação de carta. As regras começam vazias e não são apagadas — desative quando deixarem de valer."
      canRead={canRead}
    >
      {data ? <CommissionRulesView rules={data.rules} team={data.team} today={todayInBrasilia()} canWrite={can(permissions, PERMISSION.financeWrite)} /> : null}
    </FinanceShell>
  );
}
