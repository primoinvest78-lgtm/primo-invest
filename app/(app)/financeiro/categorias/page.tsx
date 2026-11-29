import { CategoriesView } from "@/components/finance/categories-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceCategories } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function CategoriasFinanceiroPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  const categories = canRead ? await getFinanceCategories(organizationId) : [];
  return (
    <FinanceShell
      active="/financeiro/categorias"
      title="Categorias"
      description="Receitas e despesas. A lista inicial é uma sugestão — renomeie, desative ou crie as suas. Desativar não apaga o histórico."
      canRead={canRead}
    >
      <CategoriesView categories={categories} canWrite={can(permissions, PERMISSION.financeWrite)} />
    </FinanceShell>
  );
}
