import { EntriesPage, type EntryFilterParams } from "@/components/finance/entries-page";

export default async function ContasAPagarPage({ searchParams }: { searchParams: Promise<EntryFilterParams> }) {
  return (
    <EntriesPage
      active="/financeiro/contas-a-pagar"
      title="Contas a pagar"
      description="O que a Primo Invest ainda precisa pagar, pelo valor que falta. Clique numa faixa para ver só aquelas contas. Pagamento pode ser parcial."
      searchParams={searchParams}
      lockKind="expense"
      defaultSituation="open"
      situations={["open", "overdue", "today", "7d", "30d", "partial", "settled", "all"]}
      dueSummary
    />
  );
}
