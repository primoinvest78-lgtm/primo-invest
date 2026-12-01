import Link from "next/link";

import { DocumentsPanel } from "@/components/credit-letters/documents/documents-panel";
import { LetterPicker } from "@/components/credit-letters/statements/letter-picker";
import { BackLink } from "@/components/ui/back-link";
import { getCreditLetterDocuments, getCreditLetterPortfolio, getDocumentedContemplation } from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";
import { documentChecklist } from "@/lib/utils/credit-letter-documents";

export default async function DocumentosCartasPage({ searchParams }: { searchParams: Promise<{ carta?: string }> }) {
  const { carta } = await searchParams;
  const { organizationId, role } = await requireActiveMembership();
  const { letters } = await getCreditLetterPortfolio(organizationId);
  const selected = carta ? letters.find((l) => l.id === carta) ?? null : null;
  const [documents, contemplation] = selected
    ? await Promise.all([getCreditLetterDocuments(organizationId, selected.id), getDocumentedContemplation(organizationId, selected.id)])
    : [[], null];
  const options = letters.map((l) => ({
    id: l.id,
    label: `${l.clientName ?? "Sem cliente"} · ${l.administratorName ?? "—"}${l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}${l.quotaNumber ? ` · Cota ${l.quotaNumber}` : ""}`,
  }));
  const incomplete = letters.filter((l) => l.isCurrent && l.documentationIncomplete);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Documentos</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Contrato, regulamento, extratos, atas, comprovantes e documentos da transferência de cada carta — guardados de forma
            privada, com o que fica liberado ao cliente sob controle da equipe.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>

      <LetterPicker options={options} selectedId={selected?.id ?? null} basePath="/cartas-de-credito/documentos" />

      {selected ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-card-beige-muted-foreground">
            <span>Carta de <strong className="text-foreground">{selected.clientName ?? "cliente não vinculado"}</strong></span>
            <Link href={`/cartas-de-credito/carteira/${selected.id}`} className="font-semibold text-accent hover:underline">Abrir ficha da carta</Link>
          </div>
          <DocumentsPanel
            key={selected.id}
            organizationId={organizationId}
            contractId={selected.id}
            documents={documents}
            checklist={documentChecklist(selected.operationType, documents.filter((d) => d.status === "active" && d.docType).map((d) => d.docType as string))}
            contemplation={contemplation}
            canEdit={role !== "viewer"}
          />
        </>
      ) : (
        <section className="card-premium rounded-2xl p-5">
          <h2 className="mb-3 text-h2 font-bold text-foreground">Cartas com documento obrigatório pendente</h2>
          {incomplete.length === 0 ? (
            <p className="text-sm text-card-beige-muted-foreground">Nenhuma — todas as cartas vigentes têm os documentos obrigatórios.</p>
          ) : (
            <ul className="space-y-2">
              {incomplete.map((l) => (
                <li key={l.id}>
                  <Link
                    href={`/cartas-de-credito/documentos?carta=${l.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-black/10 border-l-4 border-l-warning bg-black/5 px-3.5 py-2.5 transition-colors hover:bg-black/10"
                  >
                    <span className="min-w-0 line-clamp-2 break-words text-sm font-semibold text-foreground">{l.clientName ?? "Sem cliente"}</span>
                    <span className="shrink-0 text-xs text-card-beige-muted-foreground">
                      {l.administratorName ?? "—"}{l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
