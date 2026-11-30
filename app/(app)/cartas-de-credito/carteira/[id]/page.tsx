import { ArrowLeftRight, ExternalLink, FilePlus2, Files, History } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { InfoField } from "@/components/consortiums/contract-shared";
import { ContemplationValidationCard } from "@/components/credit-letters/contemplation-validation-card";
import { DocumentsSummaryPanel, FinancialPanel, HistoryPanel } from "@/components/credit-letters/detail/detail-panels";
import { JourneySteps } from "@/components/credit-letters/contemplation/journey-steps";
import { LetterDetailTabs } from "@/components/credit-letters/detail/letter-detail-tabs";
import { getContemplationTracking } from "@/lib/data/credit-letter-contemplations";
import { ContractEditorDialog } from "@/components/credit-letters/contract-editor-dialog";
import { BackLink } from "@/components/ui/back-link";
import { ShareButton } from "@/components/shared/share-button";
import { getClientRecipient } from "@/lib/data/client-messages";
import { buildContractShareContent } from "@/lib/share/builders/records";
import { Badge } from "@/components/ui/badge";
import { getConsortiumContractDetail, getConsortiumInstallments, getContractEvents } from "@/lib/data/consortiums";
import {
  getContractStatements,
  getCreditLetterDocuments,
  getDocumentedContemplation,
  getTeamDirectory,
  getTransfers,
  toCreditLetter,
} from "@/lib/data/credit-letters";
import { documentChecklist, OPEN_TRANSFER_STATUSES } from "@/lib/utils/credit-letter-documents";
import { assessContemplatedPurchase } from "@/lib/utils/contemplated-purchase";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { isEffectivelyOverdue } from "@/lib/utils/installment-helpers";
import { requireActiveMembership } from "@/lib/supabase/session";
import { CONTRACT_STATUS_VARIANT, contractStatusLabel } from "@/lib/utils/consortium-helpers";
import {
  labelOf,
  OPERATION_TYPE_LABEL,
  ORIGIN_CHANNEL_LABEL,
  PRIMO_ROLE_LABEL,
  STATEMENT_CONFIDENCE_CLASS,
  STATEMENT_CONFIDENCE_LABEL,
  STATEMENT_SOURCE_LABEL,
} from "@/lib/utils/credit-letter-labels";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

const ACTION_PRIMARY =
  "inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-card transition-transform hover:-translate-y-0.5";
const ACTION_SECONDARY =
  "inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-card transition-all hover:-translate-y-0.5 hover:bg-primary/90";

export default async function CartaDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aba?: string }>;
}) {
  const [{ id }, { aba }] = await Promise.all([params, searchParams]);
  const { organizationId, role, fullName } = await requireActiveMembership();
  const [contract, statements, team, contemplation, installments, documents, events, allTransfers, tracking] = await Promise.all([
    getConsortiumContractDetail(organizationId, id),
    getContractStatements(organizationId, id),
    getTeamDirectory(organizationId),
    getDocumentedContemplation(organizationId, id),
    getConsortiumInstallments(organizationId),
    getCreditLetterDocuments(organizationId, id),
    getContractEvents(organizationId, id),
    getTransfers(organizationId),
    getContemplationTracking(organizationId),
  ]);
  if (!contract) notFound();
  const shareRecipient = await getClientRecipient(organizationId, contract.clientId);

  const transfers = allTransfers.filter((t) => t.contractId === id);
  const activeDocTypes = documents.filter((d) => d.status === "active" && d.docType).map((d) => d.docType as string);
  const letter = toCreditLetter(
    contract,
    statements.find((s) => !s.supersededBy) ?? null,
    new Map(team.map((m) => [m.id, m.fullName])),
    { docTypes: activeDocTypes, transferPending: transfers.some((t) => OPEN_TRANSFER_STATUSES.has(t.status)) },
  );
  const letterInstallments = installments.filter((i) => i.contractId === id);
  const latest = letter.latestStatement;
  const remaining = Math.max(letter.totalInstallments - letter.paidInstallments, 0);
  const canEdit = role !== "viewer";
  const overdue = installments.filter((i) => i.contractId === id && isEffectivelyOverdue(i)).length;
  const purchaseAlerts = contemplation
    ? assessContemplatedPurchase(
        contemplation,
        latest
          ? {
              referenceDate: latest.referenceDate,
              confidence: latest.confidence,
              updatedCredit: latest.updatedCredit,
              outstandingBalance: latest.outstandingBalance,
              evidenceDocumentId: latest.evidenceDocumentId,
            }
          : null,
        overdue,
        todayInBrasilia(),
      )
    : [];

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito · {letter.consortiumType ?? "Categoria não informada"}</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">
            {letter.clientName ?? "Carta sem cliente vinculado"}
          </h1>
          <p className="mt-2 text-body text-secondary-foreground/75">
            {letter.administratorName ?? "Administradora não informada"}
            {letter.groupNumber ? ` · Grupo ${letter.groupNumber}` : ""}
            {letter.quotaNumber ? ` · Cota ${letter.quotaNumber}` : ""}
            {letter.contractNumber ? ` · Contrato ${letter.contractNumber}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-secondary-foreground">
              Crédito {formatCurrencyBRL(letter.creditAmount)}
            </span>
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-secondary-foreground">
              {letter.isContemplated ? "Contemplada" : "Não contemplada"}
            </span>
            <span className="rounded-full border border-white/15 px-2.5 py-1 text-secondary-foreground/70" title={letter.id}>
              Operação {letter.id.slice(0, 8).toUpperCase()}
            </span>
            {letter.transferPending ? (
              <span className="rounded-full border border-warning/50 bg-warning/20 px-2.5 py-1 font-semibold text-secondary-foreground">Transferência pendente</span>
            ) : null}
            {letter.documentationIncomplete ? (
              <span className="rounded-full border border-warning/50 bg-warning/20 px-2.5 py-1 font-semibold text-secondary-foreground">Documentação incompleta</span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-3 md:items-end">
          <BackLink href="/cartas-de-credito/carteira" label="Voltar à Carteira de Cartas" />
          <ShareButton content={buildContractShareContent(contract, "cartas_de_credito", `/cartas-de-credito/carteira/${contract.id}`)} suggestedRecipient={shareRecipient} senderName={fullName} />
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={CONTRACT_STATUS_VARIANT[letter.status] ?? "outline"}>{contractStatusLabel(letter.status)}</Badge>
            {canEdit ? (
              <Link href={`/cartas-de-credito/extratos?carta=${letter.id}&novo=1`} className={ACTION_PRIMARY}>
                <FilePlus2 className="h-3.5 w-3.5" /> Registrar extrato
              </Link>
            ) : null}
            {canEdit ? (
              <ContractEditorDialog
                contract={letter}
                team={team}
                documents={documents.filter((d) => d.status !== "archived").map((d) => ({ id: d.id, name: d.name }))}
                variant="button"
              />
            ) : null}
            <Link href={`/cartas-de-credito/documentos?carta=${letter.id}`} className={ACTION_SECONDARY}>
              <Files className="h-3.5 w-3.5" /> Documentos
            </Link>
            {canEdit ? (
              <Link href={`/cartas-de-credito/transferencias?carta=${letter.id}`} className={ACTION_SECONDARY}>
                <ArrowLeftRight className="h-3.5 w-3.5" /> Transferir
              </Link>
            ) : null}
            <Link href={`/consorcios/contratos/${letter.id}`} className={ACTION_SECONDARY}>
              <ExternalLink className="h-3.5 w-3.5" /> Contrato em Consórcios
            </Link>
          </div>
        </div>
      </section>

      <LetterDetailTabs
        initial={aba}
        panels={[
          {
            key: "visao-geral",
            label: "Visão Geral",
            content: (
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="card-premium rounded-2xl p-5 md:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-h2 font-bold text-foreground">Valores conferidos</h2>
                    <Link href={`/cartas-de-credito/extratos?carta=${letter.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                      <History className="h-3.5 w-3.5" /> Histórico de extratos
                    </Link>
                  </div>
                  {latest ? (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        <InfoField label="Crédito atualizado" value={latest.updatedCredit !== null ? formatCurrencyBRL(latest.updatedCredit) : null} />
                        <InfoField label="Saldo devedor" value={latest.outstandingBalance !== null ? formatCurrencyBRL(latest.outstandingBalance) : null} />
                        <InfoField label="Total pago" value={latest.totalPaid !== null ? formatCurrencyBRL(latest.totalPaid) : null} />
                        <InfoField label="Data de referência" value={formatDate(latest.referenceDate)} />
                      </div>
                      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-card-beige-muted-foreground">
                        <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${STATEMENT_CONFIDENCE_CLASS[latest.confidence] ?? ""}`}>
                          {STATEMENT_CONFIDENCE_LABEL[latest.confidence] ?? latest.confidence}
                        </span>
                        <span>{STATEMENT_SOURCE_LABEL[latest.source] ?? latest.source}</span>
                        {letter.financialDataStale ? <span className="font-semibold text-destructive">· extrato com mais de 60 dias</span> : null}
                      </div>
                    </>
                  ) : (
                    <p className="text-body-sm text-card-beige-muted-foreground">
                      Nenhum extrato registrado. Use <strong>Registrar extrato</strong> para informar os valores com data de referência e fonte.
                    </p>
                  )}
                </section>

                <section className="card-premium rounded-2xl p-5 md:p-6">
                  <h2 className="mb-4 text-h2 font-bold text-foreground">Operação</h2>
                  <div className="grid grid-cols-2 gap-4">
                    <InfoField label="Tipo de operação" value={labelOf(OPERATION_TYPE_LABEL, letter.operationType)} />
                    <InfoField
                      label="Origem"
                      value={`${labelOf(ORIGIN_CHANNEL_LABEL, letter.originChannel, "Não informada")}${letter.originDetails ? ` · ${letter.originDetails}` : ""}`}
                    />
                    <InfoField label="Responsável" value={letter.responsibleName ?? "Sem responsável"} />
                    <InfoField
                      label="Papel da Primo Invest"
                      value={`${labelOf(PRIMO_ROLE_LABEL, letter.primoRole)}${letter.primoRoleDetails ? ` · ${letter.primoRoleDetails}` : ""}`}
                    />
                    <InfoField label="Índice de reajuste" value={letter.adjustmentIndex} />
                    <InfoField label="Identificação da cota" value={letter.quotaIdentifier} />
                  </div>
                  <p className="mt-4 text-[11px] text-card-beige-muted-foreground">
                    A Primo Invest não é apresentado como administradora: quem administra o grupo é {letter.administratorName ?? "a administradora informada no contrato"}.
                  </p>
                </section>

                {contemplation ? <ContemplationValidationCard contemplation={contemplation} alerts={purchaseAlerts} /> : null}

                <section className="card-premium rounded-2xl p-5 md:p-6 lg:col-span-2">
                  <h2 className="mb-4 text-h2 font-bold text-foreground">Dados essenciais</h2>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                    <InfoField label="Crédito contratado" value={formatCurrencyBRL(letter.creditAmount)} />
                    <InfoField label="Parcelas pagas" value={String(letter.paidInstallments)} />
                    <InfoField label="Parcelas restantes" value={String(remaining)} />
                    <InfoField label="Adesão" value={formatDate(letter.startDate)} />
                    <InfoField label="Contemplação" value={letter.contemplatedAt ? formatDate(letter.contemplatedAt) : letter.isContemplated ? "Contemplada" : "Não contemplada"} />
                    <InfoField label="Última atualização" value={formatDate(letter.lastUpdate)} />
                    <InfoField label="Categoria" value={letter.category} />
                    <InfoField label="Bem de referência" value={letter.assetDescription} />
                    <InfoField label="Dia de vencimento" value={letter.installmentDueDay ? `Dia ${letter.installmentDueDay}` : null} />
                    <InfoField label="Regulamento" value={letter.regulationReference} />
                    <InfoField label="Origem da informação" value={letter.informationSource} />
                    <InfoField label="Data de conferência" value={letter.informationCheckedAt ? formatDate(letter.informationCheckedAt) : null} />
                  </div>
                  <p className="mt-4 text-[11px] text-card-beige-muted-foreground">
                    Parcelas, lances, documentos e histórico do contrato ficam em <Link href={`/consorcios/contratos/${letter.id}`} className="font-semibold text-accent hover:underline">Consórcios → Contratos</Link>.
                  </p>
                </section>
              </div>
            ),
          },
          {
            key: "financeiro",
            label: "Financeiro",
            content: <FinancialPanel contractId={letter.id} installments={letterInstallments} statements={statements} />,
          },
          {
            key: "documentos",
            label: "Documentos",
            content: (
              <DocumentsSummaryPanel
                contractId={letter.id}
                documents={documents}
                checklist={documentChecklist(letter.operationType, activeDocTypes)}
              />
            ),
          },
          {
            key: "contemplacao",
            label: "Contemplação",
            content: (() => {
              const row = tracking.find((t) => t.letter.id === letter.id);
              if (!row) return null;
              return (
                <section className="card-premium space-y-3 rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-h2 font-bold text-foreground">Da contemplação ao crédito utilizado</h2>
                    <Link href="/cartas-de-credito/contemplacoes" className="text-xs font-semibold text-accent hover:underline">Ver todas as contemplações</Link>
                  </div>
                  <JourneySteps journey={row.journey} />
                  <p className="text-xs text-card-beige-muted-foreground">Origem: <strong className="text-foreground">{row.journey.origin}</strong></p>
                  <p className="text-[11px] text-card-beige-muted-foreground">Nenhuma data de contemplação é prometida. A apuração do motor da Primo Invest é conferência e não substitui o resultado da administradora.</p>
                </section>
              );
            })(),
          },
          { key: "historico", label: "Histórico", content: <HistoryPanel events={events} transfers={transfers} /> },
        ]}
      />
    </div>
  );
}
