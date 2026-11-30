import { EntriesPage, type EntryFilterParams } from "@/components/finance/entries-page";

export default async function ContasAReceberPage({ searchParams }: { searchParams: Promise<EntryFilterParams> }) {
  return (
    <EntriesPage
      active="/financeiro/contas-a-receber"
      title="Contas a receber"
      description="O que a Primo Invest ainda tem para receber, pelo valor que falta. Clique numa faixa para ver só aqueles valores. Recebimento pode ser parcial."
      searchParams={searchParams}
      lockKind="income"
      defaultSituation="open"
      situations={["open", "overdue", "today", "7d", "30d", "partial", "settled", "all"]}
      dueSummary
    />
  );
}
