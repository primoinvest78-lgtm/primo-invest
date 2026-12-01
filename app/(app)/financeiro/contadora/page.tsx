import { AccountantView } from "@/components/finance/accountant-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function ContadoraPage() {
  const { permissions } = await requireActiveMembership();
  const canRead = can(permissions, PERMISSION.financeRead);
  return (
    <FinanceShell
      active="/financeiro/contadora"
      title="IA contadora"
      description="A contadora operacional da Primo Invest: lê o retrato financeiro, escreve o parecer do período, sugere a classificação das despesas e responde perguntas. Ela sugere; quem decide é a equipe."
      canRead={canRead}
    >
      {canRead ? <AccountantView today={todayInBrasilia()} canWrite={can(permissions, PERMISSION.financeWrite)} /> : null}
    </FinanceShell>
  );
}
