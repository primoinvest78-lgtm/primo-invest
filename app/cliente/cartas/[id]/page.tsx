import Link from "next/link";
import { notFound } from "next/navigation";

import { PortalDocumentButton } from "@/components/client-portal/portal-document-button";
import { PortalUpload } from "@/components/client-portal/portal-upload";
import { JourneySteps } from "@/components/credit-letters/contemplation/journey-steps";
import { CREDIT_STATUS_LABEL } from "@/lib/consortium-engine/credit";
import { getPortalDocuments, getPortalInstallments, getPortalLetters, getPortalUploadPrefix } from "@/lib/data/client-portal";
import { installmentSummary, isInstallmentOverdue, PORTAL_INSTALLMENT_LABEL } from "@/lib/utils/client-portal";
import { CREDIT_LETTER_DOC_TYPE_LABEL, TRANSFER_STATUS_FLOW_LABEL } from "@/lib/utils/credit-letter-documents";
import { STATEMENT_SOURCE_LABEL, labelOf } from "@/lib/utils/credit-letter-labels";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

function Stat({ label, value, tone }: { label: string; value: string; tone?: "danger" }) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</dt>
      <dd className={`text-sm font-semibold tabular-nums ${tone === "danger" ? "text-destructive" : "text-foreground"}`}>{value}</dd>
    </div>
  );
}

export default async function ClienteCartaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const letter = (await getPortalLetters()).find((l) => l.id === id);
  if (!letter) notFound();
  const [installments, documents, prefix] = await Promise.all([getPortalInstallments(id), getPortalDocuments(id), getPortalUploadPrefix()]);
  const today = todayInBrasilia();
  const summary = installmentSummary(installments, today);

  return (
    <>
      <Link href="/cliente" className="text-xs font-semibold text-accent hover:underline">← Minhas cartas</Link>

      <section className="block-navy-3d rounded-2xl p-5 md:p-6">
        <p className="text-label font-bold uppercase text-primary">{letter.category ?? "Consórcio"}</p>
        <h1 className="mt-1 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">{letter.administratorName ?? "Administradora"}</h1>
        <p className="mt-1 text-body text-secondary-foreground/75">
          {letter.groupNumber ? `Grupo ${letter.groupNumber}` : ""}{letter.quotaNumber ? ` · Cota ${letter.quotaNumber}` : ""}
          {letter.creditAmount === null ? "" : ` · Crédito ${formatCurrencyBRL(letter.creditAmount)}`}
        </p>
      </section>

      <section className="card-premium space-y-3 rounded-2xl p-5">
        <h2 className="text-h2 font-bold text-foreground">Valores</h2>
        {letter.statement ? (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat label="Crédito atualizado" value={letter.statement.updatedCredit === null ? "—" : formatCurrencyBRL(letter.statement.updatedCredit)} />
              <Stat label="Saldo devedor" value={letter.statement.outstandingBalance === null ? "—" : formatCurrencyBRL(letter.statement.outstandingBalance)} />
            </dl>
            <p className="text-xs text-card-beige-muted-foreground">
              Conforme {labelOf(STATEMENT_SOURCE_LABEL, letter.statement.source).toLowerCase()} de {formatDate(letter.statement.referenceDate)}.
            </p>
          </>
        ) : (
          <p className="text-xs text-card-beige-muted-foreground">Ainda não há extrato registrado para esta carta.</p>
        )}
      </section>

      <section className="card-premium space-y-3 rounded-2xl p-5">
        <h2 className="text-h2 font-bold text-foreground">Contemplação</h2>
        <JourneySteps journey={letter.journey} />
        <p className="text-xs text-card-beige-muted-foreground">Origem da informação: {letter.journey.origin}.</p>
        {letter.openTransferStatus ? (
          <p className="text-xs text-foreground">Transferência da cota: <strong>{labelOf(TRANSFER_STATUS_FLOW_LABEL, letter.openTransferStatus)}</strong>.</p>
        ) : null}
        {letter.credit ? (
          <dl className="grid grid-cols-2 gap-3 border-t border-black/10 pt-3 sm:grid-cols-4">
            <Stat label="Situação do crédito" value={CREDIT_STATUS_LABEL[letter.credit.status as keyof typeof CREDIT_STATUS_LABEL] ?? letter.credit.status} />
            <Stat label="Crédito líquido" value={formatCurrencyBRL(letter.credit.net)} />
            <Stat label="Utilizado" value={formatCurrencyBRL(letter.credit.used)} />
            <Stat label="Saldo do crédito" value={formatCurrencyBRL(letter.credit.remaining)} />
          </dl>
        ) : null}
      </section>

      <section className="card-premium space-y-3 rounded-2xl p-5">
        <h2 className="text-h2 font-bold text-foreground">Parcelas</h2>
        {installments.length === 0 ? (
          <p className="text-xs text-card-beige-muted-foreground">Nenhuma parcela registrada.</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Pagas" value={`${summary.paid} de ${letter.totalInstallments ?? summary.total}`} />
              <Stat label="Total pago" value={formatCurrencyBRL(summary.paidAmount)} />
              <Stat label="Em atraso" value={summary.overdue ? `${summary.overdue} · ${formatCurrencyBRL(summary.overdueAmount)}` : "Nenhuma"} tone={summary.overdue ? "danger" : undefined} />
              <Stat label="Próxima" value={summary.next ? `${formatDate(summary.next.dueDate as string)} · ${formatCurrencyBRL(summary.next.amount)}` : "—"} />
            </dl>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-black/10 text-left">
                    {["Nº", "Vencimento", "Valor", "Pago em", "Situação"].map((h) => (
                      <th key={h} className="px-2 py-2 text-[10px] font-bold uppercase text-card-beige-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {installments.map((i) => {
                    const late = isInstallmentOverdue(i, today);
                    return (
                      <tr key={i.installmentNumber} className="border-b border-black/10 last:border-b-0">
                        <td className="px-2 py-2 tabular-nums">{i.installmentNumber}</td>
                        <td className={`px-2 py-2 tabular-nums ${late ? "font-semibold text-destructive" : ""}`}>{i.dueDate ? formatDate(i.dueDate) : "—"}</td>
                        <td className="px-2 py-2 tabular-nums">{formatCurrencyBRL(i.amount)}</td>
                        <td className="px-2 py-2 tabular-nums">{i.paidAt ? formatDate(i.paidAt) : "—"}</td>
                        <td className="px-2 py-2 text-xs">{late ? "Em atraso" : PORTAL_INSTALLMENT_LABEL[i.status] ?? i.status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="card-premium space-y-3 rounded-2xl p-5">
        <h2 className="text-h2 font-bold text-foreground">Documentos</h2>
        {documents.length === 0 ? (
          <p className="text-xs text-card-beige-muted-foreground">Nenhum documento disponível ainda.</p>
        ) : (
          <ul className="space-y-2">
            {documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-black/5 px-3 py-2">
                <span className="min-w-0">
                  <span className="block line-clamp-2 break-words text-sm font-semibold text-foreground">{d.name}</span>
                  <span className="block text-[11px] text-card-beige-muted-foreground">
                    {d.docType ? CREDIT_LETTER_DOC_TYPE_LABEL[d.docType] ?? d.docType : "Documento"} · {formatDate(d.createdAt)}
                  </span>
                </span>
                <PortalDocumentButton documentId={d.id} name={d.name} />
              </li>
            ))}
          </ul>
        )}
        {prefix ? (
          <div className="border-t border-black/10 pt-4">
            <p className="mb-2 text-sm font-bold text-foreground">Enviar um documento desta carta</p>
            <PortalUpload prefix={prefix} contractId={letter.id} askTitle label="Escolher arquivo e enviar" />
            <p className="mt-2 text-[11px] text-card-beige-muted-foreground">
              Pedidos da equipe aparecem em <Link href="/cliente" className="font-semibold text-accent hover:underline">Minhas cartas → Pendências</Link>.
            </p>
          </div>
        ) : null}
      </section>
    </>
  );
}
