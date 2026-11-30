import { CategoriesView } from "@/components/finance/categories-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceCategories, getFinanceCostCenters } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function CategoriasFinanceiroPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const [categories, costCenters] = canRead
    ? await Promise.all([getFinanceCategories(organizationId), getFinanceCostCenters(organizationId)])
    : [[], []];
  return (
    <FinanceShell
      active="/financeiro/categorias"
      title="Categorias e centros de custo"
      description="Como o dinheiro é organizado: categorias de receita e despesa e as áreas da empresa. A lista inicial é uma sugestão — renomeie, desative ou crie as suas. Desativar não apaga o histórico."
      canRead={canRead}
    >
      <CategoriesView categories={categories} costCenters={costCenters} canWrite={can(permissions, PERMISSION.financeWrite)} />
    </FinanceShell>
  );
}
