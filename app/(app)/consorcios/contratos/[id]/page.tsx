import { notFound } from "next/navigation";

import { BackLink } from "@/components/ui/back-link";
import { ShareButton } from "@/components/shared/share-button";
import { getClientRecipient } from "@/lib/data/client-messages";
import { buildContractShareContent } from "@/lib/share/builders/records";
import { Badge } from "@/components/ui/badge";
import { ContractDeleteDialog } from "@/components/consortiums/contract-delete-dialog";
import { ContractDetailTabs } from "@/components/consortiums/contract-detail-tabs";
import { ContractEditorDialog } from "@/components/credit-letters/contract-editor-dialog";
import { NewTaskDialog } from "@/components/tasks/new-task-dialog";
import { getTeamDirectory } from "@/lib/data/credit-letters";
import {
  getConsortiumBids,
  getConsortiumContractDetail,
  getConsortiumInstallments,
  getContractAuditEntries,
  getContractDocuments,
  getContractEvents,
} from "@/lib/data/consortiums";
import { listTasks } from "@/lib/data/tasks";
import { requireActiveMembership } from "@/lib/supabase/session";
import { CONTRACT_STATUS_VARIANT, contractStatusLabel } from "@/lib/utils/consortium-helpers";

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { organizationId, fullName } = await requireActiveMembership();
  const contract = await getConsortiumContractDetail(organizationId, id);

  if (!contract) {
    notFound();
  }

  const [team, allInstallments, allBids, events, auditEntries, documents, allTasks] = await Promise.all([
    getTeamDirectory(organizationId),
    getConsortiumInstallments(organizationId),
    getConsortiumBids(organizationId),
    getContractEvents(organizationId, id),
    getContractAuditEntries(organizationId, id),
    getContractDocuments(organizationId, id),
    listTasks(organizationId),
  ]);

  const installments = allInstallments.filter((i) => i.contractId === id);
  const bids = allBids.filter((b) => b.contractId === id);
  const tasks = allTasks.filter((t) => t.consortiumContractId === id);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">
            Consórcios · {contract.consortiumType ?? "—"}
          </p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">
            {contract.administratorName ?? "Contrato"}
          </h1>
          <p className="mt-2 text-body text-secondary-foreground/75">
            {contract.contractNumber ?? "Sem número"}
            {contract.groupNumber ? ` · Grupo ${contract.groupNumber}` : ""}
            {contract.quotaNumber ? ` · Cota ${contract.quotaNumber}` : ""}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-3">
          <BackLink href={`/cartas-de-credito/carteira/${contract.id}`} label="Voltar à ficha da carta" />
          <ShareButton content={buildContractShareContent(contract, "consorcios", `/consorcios/contratos/${contract.id}`)} suggestedRecipient={await getClientRecipient(organizationId, contract.clientId)} senderName={fullName} />
          <div className="flex items-center gap-3">
            <Badge variant={CONTRACT_STATUS_VARIANT[contract.status] ?? "outline"}>
              {contractStatusLabel(contract.status)}
            </Badge>
            <div className="flex items-center gap-2">
              <NewTaskDialog
                consortiumContractId={contract.id}
                clientId={contract.clientId ?? undefined}
              />
              <div className="flex items-center gap-2 rounded-lg bg-primary px-2 py-1 shadow-card [&_button]:text-primary-foreground [&_button:hover]:opacity-80">
                <ContractEditorDialog contract={contract} team={team} documents={documents.filter((d) => d.status !== "archived").map((d) => ({ id: d.id, name: d.name }))} />
                <ContractDeleteDialog contract={contract} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <ContractDetailTabs
        contract={contract}
        organizationId={organizationId}
        installments={installments}
        bids={bids}
        events={events}
        auditEntries={auditEntries}
        documents={documents}
        tasks={tasks}
      />
    </div>
  );
}
