import { CostsView } from "@/components/finance/costs-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function CustosPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const data = canRead ? await getFinanceData(organizationId) : null;
  return (
    <FinanceShell
      active="/financeiro/custos"
      title="Custos fixos e variáveis"
      description="Quanto a Primo Invest gasta com custos fixos (existem todo mês) e com custos variáveis (acompanham o movimento), cada um separado, com a evolução mês a mês, as despesas extraordinárias e as despesas operacionais por área."
      canRead={canRead}
    >
      {data ? (
        <CostsView categories={data.categories} costCenters={data.costCenters} entries={data.entries} movements={data.movements} today={todayInBrasilia()} />
      ) : null}
    </FinanceShell>
  );
}
