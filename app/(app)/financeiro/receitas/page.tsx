import { EntriesPage, type EntryFilterParams } from "@/components/finance/entries-page";

export default async function ReceitasPage({ searchParams }: { searchParams: Promise<EntryFilterParams> }) {
  return (
    <EntriesPage
      active="/financeiro/receitas"
      title="Receitas"
      description="De onde vem o dinheiro da Primo Invest: comissões, serviços, operações e rendimentos. Uma receita só aumenta o saldo quando o recebimento é registrado."
      searchParams={searchParams}
      lockKind="income"
      defaultSituation="all"
    />
  );
}
