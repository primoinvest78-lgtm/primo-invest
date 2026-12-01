import { FinanceShell } from "@/components/finance/finance-shell";
import { SnapshotView } from "@/components/finance/snapshot-view";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinancialSnapshot } from "@/lib/data/finance-snapshot";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";

export default async function RetratoFinanceiroPage({ searchParams }: { searchParams: Promise<{ de?: string; ate?: string }> }) {
  const [{ organizationId, permissions }, sp] = await Promise.all([requireActiveMembership(), searchParams]);
  const canRead = can(permissions, PERMISSION.financeRead);
  const snapshot = canRead ? await getFinancialSnapshot(organizationId, sp.de, sp.ate) : null;
  return (
    <FinanceShell
      active="/financeiro/retrato"
      title="Retrato financeiro"
      description="Todos os números da Gestão Financeira num formato só, com a origem de cada um. É o que o contador baixa e o que a futura IA contadora vai ler."
      canRead={canRead}
    >
      {snapshot ? <SnapshotView key={`${snapshot.periodo.de}-${snapshot.periodo.ate}`} snapshot={snapshot} today={todayInBrasilia()} /> : null}
    </FinanceShell>
  );
}
