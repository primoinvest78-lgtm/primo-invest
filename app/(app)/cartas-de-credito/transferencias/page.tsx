import { TransfersView } from "@/components/credit-letters/transfers/transfers-view";
import { BackLink } from "@/components/ui/back-link";
import {
  getCreditLetterPortfolio,
  getNewOperationOptions,
  getTransferApprovalDocuments,
  getTransfers,
} from "@/lib/data/credit-letters";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function TransferenciasPage({ searchParams }: { searchParams: Promise<{ carta?: string }> }) {
  const { carta } = await searchParams;
  const { organizationId, role } = await requireActiveMembership();
  const [transfers, { letters }, { clients }, approvalDocs] = await Promise.all([
    getTransfers(organizationId),
    getCreditLetterPortfolio(organizationId),
    getNewOperationOptions(organizationId),
    getTransferApprovalDocuments(organizationId),
  ]);
  const letterOptions = letters
    .filter((l) => l.isCurrent)
    .map((l) => ({
      id: l.id,
      clientId: l.clientId,
      clientName: l.clientName,
      transferPending: l.transferPending,
      label: `${l.clientName ?? "Sem cliente"} · ${l.administratorName ?? "—"}${l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}${l.quotaNumber ? ` · Cota ${l.quotaNumber}` : ""}`,
    }));

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Transferências de Cotas</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Troca de titularidade das cartas, do pedido à confirmação pela administradora. Nada é confirmado sem a evidência, e o
            histórico de antigos titulares é preservado.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>
      <TransfersView
        transfers={transfers}
        letters={letterOptions}
        clients={clients.map((c) => ({ id: c.id, fullName: c.fullName }))}
        approvalDocs={approvalDocs}
        canEdit={role !== "viewer"}
        initialLetterId={letterOptions.some((l) => l.id === carta) ? (carta as string) : null}
      />
    </div>
  );
}
