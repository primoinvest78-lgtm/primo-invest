import { EntriesPage, type EntryFilterParams } from "@/components/finance/entries-page";

export default async function DespesasPage({ searchParams }: { searchParams: Promise<EntryFilterParams> }) {
  return (
    <EntriesPage
      active="/financeiro/despesas"
      title="Despesas"
      description="Para onde vai o dinheiro: por categoria, tipo (fixa, variável, extraordinária, compra de bens) e área da empresa. Uma despesa só reduz o saldo quando o pagamento é registrado."
      searchParams={searchParams}
      lockKind="expense"
      defaultSituation="all"
      natureSummary
    />
  );
}
