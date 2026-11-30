import { EntriesPage, type EntryFilterParams } from "@/components/finance/entries-page";

export default async function LancamentosPage({ searchParams }: { searchParams: Promise<EntryFilterParams> }) {
  return (
    <EntriesPage
      active="/financeiro/lancamentos"
      title="Todos os lançamentos"
      description="Receitas e despesas juntas, em qualquer situação. Pagamentos podem ser parciais; para desfazer, estorne com motivo. Nada é apagado."
      searchParams={searchParams}
    />
  );
}
