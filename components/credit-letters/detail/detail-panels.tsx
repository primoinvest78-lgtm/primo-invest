import { ArrowRight, CheckCircle2, Circle, FileText } from "lucide-react";
import Link from "next/link";

import type { ConsortiumEvent, ConsortiumInstallment } from "@/lib/data/consortiums";
import type { CreditLetterDocument, CreditLetterStatement, CreditLetterTransfer } from "@/lib/data/credit-letters";
import { CREDIT_LETTER_DOC_TYPE_LABEL, TRANSFER_STATUS_FLOW_LABEL, type ChecklistItem } from "@/lib/utils/credit-letter-documents";
import { STATEMENT_CONFIDENCE_LABEL, STATEMENT_SOURCE_LABEL } from "@/lib/utils/credit-letter-labels";
import { formatCurrencyBRL, formatDate, formatDateTime } from "@/lib/utils/format";
import { INSTALLMENT_STATUS_LABEL, isEffectivelyOverdue } from "@/lib/utils/installment-helpers";

const LINK = "text-xs font-semibold text-accent hover:underline";

function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card-premium rounded-2xl p-5 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-h2 font-bold text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/* ── Financeiro ─────────────────────────────────────────────────────── */
export function FinancialPanel({
  contractId,
  installments,
  statements,
}: {
  contractId: string;
  installments: ConsortiumInstallment[];
  statements: CreditLetterStatement[];
}) {
  const sorted = [...installments].sort((a, b) => a.installmentNumber - b.installmentNumber);
  const overdue = sorted.filter(isEffectivelyOverdue);
  const paid = sorted.filter((i) => i.status === "paid");
  return (
    <div className="space-y-5">
      <Card title="Parcelas" action={<Link href={`/consorcios/contratos/${contractId}`} className={LINK}>Registrar parcelas em Consórcios</Link>}>
        <div className="mb-3 grid grid-cols-3 gap-3 text-sm">
          <p><span className="block text-[10px] font-bold uppercase text-card-beige-muted-foreground">Cadastradas</span>{sorted.length}</p>
          <p><span className="block text-[10px] font-bold uppercase text-card-beige-muted-foreground">Pagas</span>{paid.length}</p>
          <p className={overdue.length ? "text-destructive" : ""}><span className="block text-[10px] font-bold uppercase text-card-beige-muted-foreground">Em atraso</span>{overdue.length}</p>
        </div>
        {sorted.length === 0 ? (
          <p className="text-sm text-card-beige-muted-foreground">Nenhuma parcela individual cadastrada. O total de parcelas pagas do contrato continua sendo a referência.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-black/10 text-left">
                  {["Nº", "Vencimento", "Valor", "Pago", "Pago em", "Situação"].map((h) => (
                    <th key={h} className="px-2 py-2 text-[10px] font-bold uppercase text-card-beige-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((i) => {
                  const late = isEffectivelyOverdue(i);
                  return (
                    <tr key={i.id} className="border-b border-black/5 last:border-b-0">
                      <td className="px-2 py-1.5 tabular-nums">{i.installmentNumber}</td>
                      <td className={`px-2 py-1.5 ${late ? "font-semibold text-destructive" : ""}`}>{formatDate(i.dueDate)}</td>
                      <td className="px-2 py-1.5 tabular-nums">{formatCurrencyBRL(i.amount)}</td>
                      <td className="px-2 py-1.5 tabular-nums">{i.paidAmount !== null ? formatCurrencyBRL(i.paidAmount) : "—"}</td>
                      <td className="px-2 py-1.5">{formatDate(i.paidAt)}</td>
                      <td className="px-2 py-1.5">{late ? "Em atraso" : INSTALLMENT_STATUS_LABEL[i.status] ?? i.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title="Histórico de valores" action={<Link href={`/cartas-de-credito/extratos?carta=${contractId}`} className={LINK}>Abrir Extratos e Valores</Link>}>
        {statements.length === 0 ? (
          <p className="text-sm text-card-beige-muted-foreground">Nenhum extrato registrado.</p>
        ) : (
          <ul className="space-y-2">
            {statements.slice(0, 6).map((s) => (
              <li key={s.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-black/5 px-3 py-2 text-sm ${s.supersededBy ? "opacity-60" : ""}`}>
                <span className="text-foreground">{formatDate(s.referenceDate)} · {STATEMENT_SOURCE_LABEL[s.source] ?? s.source}</span>
                <span className="text-xs text-card-beige-muted-foreground">
                  Atualizado {s.updatedCredit !== null ? formatCurrencyBRL(s.updatedCredit) : "—"} · Saldo {s.outstandingBalance !== null ? formatCurrencyBRL(s.outstandingBalance) : "—"} ·{" "}
                  {STATEMENT_CONFIDENCE_LABEL[s.confidence] ?? s.confidence}{s.supersededBy ? " · substituído" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ── Documentos ─────────────────────────────────────────────────────── */
export function DocumentsSummaryPanel({
  contractId,
  documents,
  checklist,
}: {
  contractId: string;
  documents: CreditLetterDocument[];
  checklist: ChecklistItem[];
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Documentos exigidos" action={<Link href={`/cartas-de-credito/documentos?carta=${contractId}`} className={LINK}>Enviar e gerenciar</Link>}>
        <ul className="space-y-1.5">
          {checklist.map((i) => (
            <li key={i.type} className="flex items-center gap-2 text-sm">
              {i.present ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className={`h-4 w-4 ${i.required ? "text-destructive" : "text-card-beige-muted-foreground"}`} />}
              <span className="text-foreground">{i.label}</span>
              <span className="text-[11px] text-card-beige-muted-foreground">{i.required ? "obrigatório" : "conforme o caso"}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Documentos enviados">
        {documents.length === 0 ? (
          <p className="text-sm text-card-beige-muted-foreground">Nenhum documento enviado.</p>
        ) : (
          <ul className="space-y-1.5">
            {documents.map((d) => (
              <li key={d.id} className={`flex items-center gap-2 text-sm ${d.status === "archived" ? "opacity-60" : ""}`}>
                <FileText className="h-4 w-4 shrink-0 text-card-beige-muted-foreground" />
                <span className="min-w-0 truncate text-foreground">{d.name}</span>
                <span className="shrink-0 text-[11px] text-card-beige-muted-foreground">
                  {d.docType ? CREDIT_LETTER_DOC_TYPE_LABEL[d.docType] : "Sem tipo"}{d.clientVisible ? " · liberado ao cliente" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ── Histórico ──────────────────────────────────────────────────────── */
const EVENT_LABEL: Record<string, string> = {
  operation_created: "Operação cadastrada",
  document_uploaded: "Documento enviado",
  transfer_confirmed: "Transferência confirmada",
  status_change: "Situação alterada",
  update: "Dados atualizados",
  installment_added: "Parcela registrada",
  payment: "Pagamento",
  contemplation: "Contemplação",
  bid_won: "Lance vencedor",
};

export function HistoryPanel({ events, transfers }: { events: ConsortiumEvent[]; transfers: CreditLetterTransfer[] }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Eventos da carta">
        {events.length === 0 ? (
          <p className="text-sm text-card-beige-muted-foreground">Nenhum evento registrado.</p>
        ) : (
          <ol className="space-y-2 border-l border-black/10 pl-4">
            {events.map((e) => (
              <li key={e.id} className="text-sm">
                <p className="font-semibold text-foreground">{EVENT_LABEL[e.eventType] ?? "Registro"}</p>
                <p className="text-xs text-card-beige-muted-foreground">{formatDate(e.eventDate)} · {e.description ?? "—"}</p>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <Card title="Titulares" action={<Link href="/cartas-de-credito/transferencias" className={LINK}>Abrir Transferências</Link>}>
        {transfers.length === 0 ? (
          <p className="text-sm text-card-beige-muted-foreground">Nenhuma transferência registrada para esta carta.</p>
        ) : (
          <ul className="space-y-2">
            {transfers.map((t) => (
              <li key={t.id} className="rounded-xl border border-black/10 bg-black/5 px-3 py-2 text-sm">
                <p className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
                  {t.fromClientName ?? t.fromHolderName ?? "—"} <ArrowRight className="h-3.5 w-3.5" /> {t.toClientName ?? "—"}
                </p>
                <p className="text-xs text-card-beige-muted-foreground">
                  {TRANSFER_STATUS_FLOW_LABEL[t.status] ?? t.status} · solicitada em {formatDateTime(t.requestedAt)}
                  {t.confirmedAt ? ` · confirmada em ${formatDate(t.confirmedAt)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
