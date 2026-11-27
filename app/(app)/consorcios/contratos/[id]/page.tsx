import { notFound } from "next/navigation";

import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { ContractDeleteDialog } from "@/components/consortiums/contract-delete-dialog";
import { ContractDetailTabs } from "@/components/consortiums/contract-detail-tabs";
import { ContractEditDialog } from "@/components/consortiums/contract-edit-dialog";
import { NewTaskDialog } from "@/components/tasks/new-task-dialog";
import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { listClients } from "@/lib/data/clients";
import {
  getConsortiumBids,
  getConsortiumContractDetail,
  getConsortiumInstallments,
  getContractAuditEntries,
  getContractDocuments,
  getContractEvents,
} from "@/lib/data/consortiums";
import { getContractStatements, getTeamDirectory } from "@/lib/data/credit-letters";
import { listTasks } from "@/lib/data/tasks";
import { requireActiveMembership } from "@/lib/supabase/session";
import { CONTRACT_STATUS_VARIANT, contractStatusLabel } from "@/lib/utils/consortium-helpers";
import { CONTEMPLATED_STATUSES } from "@/lib/utils/credit-letter-labels";
import { formatCurrencyBRL } from "@/lib/utils/format";

export default async function ContractDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aba?: string; novo?: string }>;
}) {
  const [{ id }, { aba, novo }] = await Promise.all([params, searchParams]);
  const { organizationId, role } = await requireActiveMembership();
  const contract = await getConsortiumContractDetail(organizationId, id);

  if (!contract) {
    notFound();
  }

  const [clients, allInstallments, allBids, events, auditEntries, documents, allTasks, statements, team] = await Promise.all([
    listClients(organizationId),
    getConsortiumInstallments(organizationId),
    getConsortiumBids(organizationId),
    getContractEvents(organizationId, id),
    getContractAuditEntries(organizationId, id),
    getContractDocuments(organizationId, id),
    listTasks(organizationId),
    getContractStatements(organizationId, id),
    getTeamDirectory(organizationId),
  ]);
  const responsibleName = contract.responsibleId ? (team.find((m) => m.id === contract.responsibleId)?.fullName ?? null) : null;
  const isContemplated = CONTEMPLATED_STATUSES.has(contract.status) || Boolean(contract.contemplatedAt);

  const installments = allInstallments.filter((i) => i.contractId === id);
  const bids = allBids.filter((b) => b.contractId === id);
  const tasks = allTasks.filter((t) => t.consortiumContractId === id);
  const clientOptions = clients.map((c) => ({ id: c.id, fullName: c.fullName }));

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">
            Cartas de Crédito · {contract.consortiumType ?? "Categoria não informada"}
          </p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">
            {contract.clientName ?? "Carta sem cliente vinculado"}
          </h1>
          <p className="mt-2 text-body text-secondary-foreground/75">
            {contract.administratorName ?? "Administradora não informada"}
            {contract.groupNumber ? ` · Grupo ${contract.groupNumber}` : ""}
            {contract.quotaNumber ? ` · Cota ${contract.quotaNumber}` : ""}
            {contract.contractNumber ? ` · Contrato ${contract.contractNumber}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-secondary-foreground">
              Crédito {formatCurrencyBRL(contract.creditAmount)}
            </span>
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-secondary-foreground">
              {isContemplated ? "Contemplada" : "Não contemplada"}
            </span>
            <span className="rounded-full border border-white/15 px-2.5 py-1 text-secondary-foreground/70" title={contract.id}>
              Operação {contract.id.slice(0, 8).toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-3">
          <BackLink href="/consorcios/contratos" label="Voltar à Carteira de Cartas" />
          <div className="flex items-center gap-3">
            <Badge variant={CONTRACT_STATUS_VARIANT[contract.status] ?? "outline"}>
              {contractStatusLabel(contract.status)}
            </Badge>
            <div className="flex flex-wrap items-center gap-2">
              {role !== "viewer" ? (
                <Link
                  href={`/consorcios/contratos/${contract.id}?aba=extratos&novo=1`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-card transition-transform hover:-translate-y-0.5"
                >
                  <FilePlus2 className="h-3.5 w-3.5" /> Registrar extrato
                </Link>
              ) : null}
              <NewTaskDialog
                consortiumContractId={contract.id}
                clientId={contract.clientId ?? undefined}
              />
              <div className="flex items-center gap-2.5 rounded-lg bg-card px-2.5 py-1.5 shadow-card">
                <ContractEditDialog contract={contract} clients={clientOptions} team={team} />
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
        statements={statements}
        responsibleName={responsibleName}
        canEdit={role !== "viewer"}
        initialTab={aba}
        openNewStatement={novo === "1" && role !== "viewer"}
      />
    </div>
  );
}
