import { EntriesPage, type EntryFilterParams } from "@/components/finance/entries-page";
import { OperationIncomePanel } from "@/components/finance/operation-income-panel";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { countOperationsWithoutIncome, getFinanceCategories, getFinanceSettings } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function ReceitasPage({ searchParams }: { searchParams: Promise<EntryFilterParams> }) {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const [settings, categories, pending] = canRead
    ? await Promise.all([getFinanceSettings(organizationId), getFinanceCategories(organizationId), countOperationsWithoutIncome(organizationId).catch(() => 0)])
    : [null, [], 0];
  return (
    <EntriesPage
      active="/financeiro/receitas"
      title="Receitas"
      description="De onde vem o dinheiro da Primo Invest: comissões, serviços, operações e rendimentos. Uma receita só aumenta o saldo quando o recebimento é registrado."
      searchParams={searchParams}
      lockKind="income"
      defaultSituation="all"
      top={canRead ? <OperationIncomePanel settings={settings} categories={categories} pending={pending} canWrite={can(permissions, PERMISSION.financeWrite)} /> : null}
    />
  );
}
