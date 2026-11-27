"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ContractBidsTab } from "@/components/consortiums/tabs/contract-bids-tab";
import { ContractContemplationTab } from "@/components/consortiums/tabs/contract-contemplation-tab";
import { ContractDataTab } from "@/components/consortiums/tabs/contract-data-tab";
import { ContractDocumentsTab } from "@/components/consortiums/tabs/contract-documents-tab";
import { ContractHistoryTab } from "@/components/consortiums/tabs/contract-history-tab";
import { ContractInstallmentsTab } from "@/components/consortiums/tabs/contract-installments-tab";
import { ContractNotesTab } from "@/components/consortiums/tabs/contract-notes-tab";
import { ContractOverviewTab } from "@/components/consortiums/tabs/contract-overview-tab";
import { ContractStatementsTab } from "@/components/consortiums/tabs/contract-statements-tab";
import type {
  ConsortiumBid,
  ConsortiumContract,
  ConsortiumEvent,
  ConsortiumInstallment,
  ContractAuditEntry,
  ContractDocument,
} from "@/lib/data/consortiums";
import type { CreditLetterStatement } from "@/lib/data/credit-letters";
import type { TaskItem } from "@/lib/data/tasks";

const TABS = ["overview", "data", "statements", "installments", "bids", "contemplation", "documents", "history", "notes"] as const;
/** Nomes em português usados no endereço (?aba=extratos). */
const TAB_ALIAS: Record<string, (typeof TABS)[number]> = {
  "visao-geral": "overview", dados: "data", extratos: "statements", parcelas: "installments", lances: "bids",
  contemplacao: "contemplation", documentos: "documents", historico: "history", observacoes: "notes",
};

export function ContractDetailTabs({
  contract,
  organizationId,
  installments,
  bids,
  events,
  auditEntries,
  documents,
  tasks,
  statements,
  responsibleName,
  canEdit,
  initialTab,
  openNewStatement = false,
}: {
  contract: ConsortiumContract;
  organizationId: string;
  installments: ConsortiumInstallment[];
  bids: ConsortiumBid[];
  events: ConsortiumEvent[];
  auditEntries: ContractAuditEntry[];
  documents: ContractDocument[];
  tasks: TaskItem[];
  statements: CreditLetterStatement[];
  responsibleName: string | null;
  canEdit: boolean;
  initialTab?: string;
  /** Abre o formulário "Registrar extrato" ao chegar (botão do cabeçalho / da Carteira). */
  openNewStatement?: boolean;
}) {
  const latest = statements.find((s) => !s.supersededBy) ?? null;
  const fromUrl = initialTab ? (TAB_ALIAS[initialTab] ?? initialTab) : "overview";
  const defaultTab = (TABS as readonly string[]).includes(fromUrl) ? fromUrl : "overview";
  return (
    <Tabs key={defaultTab} defaultValue={defaultTab}>
      <TabsList variant="line" className="w-full justify-start overflow-x-auto">
        <TabsTrigger value="overview">Visão Geral</TabsTrigger>
        <TabsTrigger value="data">Dados do Contrato</TabsTrigger>
        <TabsTrigger value="statements">Extratos e valores</TabsTrigger>
        <TabsTrigger value="installments">Parcelas</TabsTrigger>
        <TabsTrigger value="bids">Lances</TabsTrigger>
        <TabsTrigger value="contemplation">Contemplação</TabsTrigger>
        <TabsTrigger value="documents">Documentos</TabsTrigger>
        <TabsTrigger value="history">Histórico</TabsTrigger>
        <TabsTrigger value="notes">Observações</TabsTrigger>
      </TabsList>

      <TabsContent value="overview" className="mt-5">
        <ContractOverviewTab contract={contract} tasks={tasks} installments={installments} latestStatement={latest} />
      </TabsContent>
      <TabsContent value="data" className="mt-5">
        <ContractDataTab contract={contract} responsibleName={responsibleName} />
      </TabsContent>
      <TabsContent value="statements" className="mt-5">
        <ContractStatementsTab
          contractId={contract.id}
          statements={statements}
          documents={documents}
          canEdit={canEdit}
          openOnLoad={openNewStatement}
        />
      </TabsContent>
      <TabsContent value="installments" className="mt-5">
        <ContractInstallmentsTab contract={contract} installments={installments} />
      </TabsContent>
      <TabsContent value="bids" className="mt-5">
        <ContractBidsTab contract={contract} bids={bids} />
      </TabsContent>
      <TabsContent value="contemplation" className="mt-5">
        <ContractContemplationTab contract={contract} bids={bids} />
      </TabsContent>
      <TabsContent value="documents" className="mt-5">
        <ContractDocumentsTab
          contractId={contract.id}
          clientId={contract.clientId}
          organizationId={organizationId}
          documents={documents}
        />
      </TabsContent>
      <TabsContent value="history" className="mt-5">
        <ContractHistoryTab events={events} auditEntries={auditEntries} />
      </TabsContent>
      <TabsContent value="notes" className="mt-5">
        <ContractNotesTab contractId={contract.id} clientId={contract.clientId} notes={contract.notes} />
      </TabsContent>
    </Tabs>
  );
}
