import { EntriesView } from "@/components/finance/entries-view";
import { FinanceShell } from "@/components/finance/finance-shell";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData, getOperationOptions } from "@/lib/data/finance";
import { requireActiveMembership } from "@/lib/supabase/session";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { isSituation, NATURE_LABEL, type FinanceKind, type FinanceNature, type Situation } from "@/lib/utils/finance";

export type EntryFilterParams = { situacao?: string; tipo?: string; categoria?: string; area?: string; natureza?: string; id?: string; mes?: string; comprovante?: string };

/** Lê os filtros dos links (?situacao=vencidos…) — tudo o que não é reconhecido é ignorado. */
function parseFilters(sp: EntryFilterParams) {
  const kind: FinanceKind | undefined = sp.tipo === "receita" || sp.tipo === "income" ? "income" : sp.tipo === "despesa" || sp.tipo === "expense" ? "expense" : undefined;
  const nature: FinanceNature | "none" | undefined = sp.natureza === "sem" ? "none" : sp.natureza && sp.natureza in NATURE_LABEL ? (sp.natureza as FinanceNature) : undefined;
  return {
    situation: isSituation(sp.situacao) ? sp.situacao : undefined,
    kind,
    categoryId: sp.categoria || undefined,
    centerId: sp.area === "sem" ? ("none" as const) : sp.area || undefined,
    nature,
    focusId: sp.id || undefined,
    month: sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : undefined,
    noReceipt: sp.comprovante === "sem",
  };
}

/**
 * Página de lista da Gestão Financeira. Lançamentos (todos), Receitas,
 * Despesas, Contas a pagar e Contas a receber usam a mesma lista, com o tipo
 * travado e a situação inicial de cada tela.
 */
export async function EntriesPage({
  active,
  title,
  description,
  searchParams,
  lockKind,
  defaultSituation = "open",
  situations,
  dueSummary,
  natureSummary,
  top,
}: {
  active: string;
  title: string;
  description: string;
  searchParams: Promise<EntryFilterParams>;
  lockKind?: FinanceKind;
  defaultSituation?: Situation;
  situations?: Situation[];
  dueSummary?: boolean;
  natureSummary?: boolean;
  /** Conteúdo extra acima da lista (ex.: receita das operações em Receitas). */
  top?: React.ReactNode;
}) {
  const [{ organizationId, permissions }, sp] = await Promise.all([requireActiveMembership(), searchParams]);
  const canRead = can(permissions, PERMISSION.financeRead);
  const [data, operations] = canRead ? await Promise.all([getFinanceData(organizationId), getOperationOptions(organizationId)]) : [null, []];
  const initial = parseFilters(sp);
  if (!initial.situation) initial.situation = defaultSituation;
  return (
    <FinanceShell active={active} title={title} description={description} canRead={canRead}>
      {data && top ? <div className="mb-4">{top}</div> : null}
      {data ? (
        <EntriesView
          // Um link novo (outros filtros) recomeça a lista com os filtros dele.
          key={JSON.stringify(initial)}
          entries={data.entries}
          movements={data.movements}
          categories={data.categories}
          accounts={data.accounts}
          costCenters={data.costCenters}
          today={todayInBrasilia()}
          canWrite={can(permissions, PERMISSION.financeWrite)}
          organizationId={organizationId}
          lockKind={lockKind}
          initial={initial}
          situations={situations}
          dueSummary={dueSummary}
          natureSummary={natureSummary}
          operations={operations}
        />
      ) : null}
    </FinanceShell>
  );
}
