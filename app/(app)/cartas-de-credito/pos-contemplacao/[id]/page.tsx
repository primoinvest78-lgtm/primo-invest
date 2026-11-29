import Link from "next/link";
import { notFound } from "next/navigation";

import { CreditWorkspaceView } from "@/components/consortium-engine/credit-workspace";
import { BackLink } from "@/components/ui/back-link";
import { listEngineEvents } from "@/lib/data/consortium-engine";
import { getCreditWorkspace } from "@/lib/data/consortium-credit";
import { getCreditLetterPortfolio } from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";

/** Acompanhamento do crédito de uma carta — mesmas regras e telas do pós-contemplação do motor. */
export default async function PosContemplacaoDetalhePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { organizationId, permissions } = await requireActiveMembership();
  const [ws, events, { letters }] = await Promise.all([
    getCreditWorkspace(organizationId, id),
    listEngineEvents(organizationId, { entityId: id, limit: 40 }),
    getCreditLetterPortfolio(organizationId),
  ]);
  if (!ws) notFound();
  const op = ws.operation;
  const letter = op.contractId ? letters.find((l) => l.id === op.contractId) : undefined;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito · Pós-Contemplação</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">{letter?.clientName ?? "Acompanhamento do crédito"}</h1>
          <p className="mt-2 text-body text-secondary-foreground/75">
            {letter ? `${letter.administratorName ?? "—"}${letter.groupNumber ? ` · Grupo ${letter.groupNumber}` : ""}${letter.quotaNumber ? ` · Cota ${letter.quotaNumber}` : ""} · ` : ""}
            Origem: {op.creditLetterContemplationId ? "contemplação confirmada pela administradora" : "contemplação conferida no conferência de apuração"}
          </p>
          {letter ? (
            <Link href={`/cartas-de-credito/carteira/${letter.id}`} className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">
              Abrir ficha da carta
            </Link>
          ) : null}
        </div>
        <BackLink href="/cartas-de-credito/pos-contemplacao" label="Voltar ao Pós-Contemplação" />
      </section>
      <CreditWorkspaceView ws={ws} permissions={permissions} events={events} />
    </div>
  );
}
