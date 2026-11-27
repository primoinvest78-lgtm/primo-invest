import Link from "next/link";

import { LetterPicker } from "@/components/credit-letters/statements/letter-picker";
import { StatementsPanel } from "@/components/credit-letters/statements/statements-panel";
import { BackLink } from "@/components/ui/back-link";
import { getContractDocuments } from "@/lib/data/consortiums";
import { getContractStatements, getCreditLetterPortfolio } from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";
import { STATEMENT_CONFIDENCE_LABEL } from "@/lib/utils/credit-letter-labels";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

/**
 * Extratos e Valores — página própria do módulo Cartas de Crédito.
 * Sem carta escolhida: lista de todas as cartas com o último extrato.
 * Com ?carta=…: histórico completo e registro/correção de extratos daquela carta.
 */
export default async function ExtratosPage({
  searchParams,
}: {
  searchParams: Promise<{ carta?: string; novo?: string }>;
}) {
  const { carta, novo } = await searchParams;
  const { organizationId, role } = await requireActiveMembership();
  const canEdit = role !== "viewer";
  const { letters } = await getCreditLetterPortfolio(organizationId);
  const selected = carta ? letters.find((l) => l.id === carta) ?? null : null;
  const [statements, documents] = selected
    ? await Promise.all([getContractStatements(organizationId, selected.id), getContractDocuments(organizationId, selected.id)])
    : [[], []];

  const options = letters.map((l) => ({
    id: l.id,
    label: `${l.clientName ?? "Sem cliente"} · ${l.administratorName ?? "—"}${l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}${l.quotaNumber ? ` · Cota ${l.quotaNumber}` : ""}`,
  }));

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Extratos e Valores</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Valores das cartas informados pela administradora ou por outra fonte, sempre com data de referência e fonte. Nada é
            sobrescrito; correções ficam registradas com motivo.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>

      <LetterPicker options={options} selectedId={selected?.id ?? null} />

      {selected ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-card-beige-muted-foreground">
            <span>
              Carta de <strong className="text-foreground">{selected.clientName ?? "cliente não vinculado"}</strong> · crédito contratado{" "}
              {formatCurrencyBRL(selected.creditAmount)}
            </span>
            <Link href={`/cartas-de-credito/carteira/${selected.id}`} className="font-semibold text-accent hover:underline">
              Abrir ficha da carta
            </Link>
          </div>
          <StatementsPanel
            key={selected.id}
            contractId={selected.id}
            statements={statements}
            documents={documents}
            canEdit={canEdit}
            openOnLoad={novo === "1" && canEdit}
          />
        </>
      ) : (
        <div className="card-premium overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-black/10 bg-black/5 text-left">
                {["Carta", "Último extrato", "Crédito atualizado", "Saldo devedor", "Confirmação", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {letters.filter((l) => l.isCurrent).map((l) => (
                <tr key={l.id} className="border-b border-black/10 last:border-b-0 hover:bg-black/5">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">{l.clientName ?? "Sem cliente vinculado"}</p>
                    <p className="text-xs text-card-beige-muted-foreground">
                      {l.administratorName ?? "—"}{l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}{l.quotaNumber ? ` · Cota ${l.quotaNumber}` : ""}
                    </p>
                  </td>
                  <td className={`px-4 py-3 ${l.financialDataStale ? "text-destructive" : "text-foreground"}`}>
                    {l.latestStatement ? formatDate(l.latestStatement.referenceDate) : "Sem extrato"}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-foreground">
                    {l.latestStatement?.updatedCredit != null ? formatCurrencyBRL(l.latestStatement.updatedCredit) : "—"}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-foreground">
                    {l.latestStatement?.outstandingBalance != null ? formatCurrencyBRL(l.latestStatement.outstandingBalance) : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-card-beige-muted-foreground">
                    {l.latestStatement ? STATEMENT_CONFIDENCE_LABEL[l.latestStatement.confidence] ?? l.latestStatement.confidence : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/cartas-de-credito/extratos?carta=${l.id}${canEdit ? "&novo=1" : ""}`}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-primary/50 bg-primary/15 px-2.5 py-1 text-xs font-bold text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                    >
                      {canEdit ? "Registrar extrato" : "Ver extratos"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
