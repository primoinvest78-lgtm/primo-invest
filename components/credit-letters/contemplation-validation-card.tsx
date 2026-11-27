import { AlertTriangle, CircleAlert, ShieldCheck } from "lucide-react";

import { InfoField } from "@/components/consortiums/contract-shared";
import type { DocumentedContemplation } from "@/lib/data/credit-letters";
import type { PurchaseAlert } from "@/lib/utils/contemplated-purchase";
import {
  CONTEMPLATION_METHOD_LABEL,
  CONTEMPLATION_SOURCE_LABEL,
  CONTEMPLATION_STATUS_LABEL,
  labelOf,
  TRANSFER_STATUS_LABEL,
  USAGE_STATUS_LABEL,
  VERIFICATION_STATUS_CLASS,
  VERIFICATION_STATUS_LABEL,
} from "@/lib/utils/credit-letter-labels";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

const money = (v: number | null) => (v === null ? null : formatCurrencyBRL(v));

/**
 * Cota contemplada adquirida: dados informados pela administradora e a situação
 * objetiva da validação. Só consulta — anexar documentos e confirmar a
 * transferência fica nas páginas próprias (Fase 4).
 */
export function ContemplationValidationCard({ contemplation: c, alerts }: { contemplation: DocumentedContemplation; alerts: PurchaseAlert[] }) {
  return (
    <section className="card-premium rounded-2xl p-5 md:p-6 lg:col-span-2">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-h2 font-bold text-foreground">Cota contemplada adquirida</h2>
        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${VERIFICATION_STATUS_CLASS[c.verificationStatus] ?? ""}`}>
          {VERIFICATION_STATUS_LABEL[c.verificationStatus] ?? c.verificationStatus}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <InfoField label="Contemplação" value={formatDate(c.contemplationDate)} />
        <InfoField label="Forma" value={labelOf(CONTEMPLATION_METHOD_LABEL, c.method)} />
        <InfoField label="Assembleia" value={c.assemblyNumber ? `${c.assemblyNumber}${c.assemblyDate ? ` · ${formatDate(c.assemblyDate)}` : ""}` : null} />
        <InfoField label="Ata" value={c.minutesNumber} />
        <InfoField label="Fonte" value={labelOf(CONTEMPLATION_SOURCE_LABEL, c.source)} />
        <InfoField label="Contemplação (situação)" value={labelOf(CONTEMPLATION_STATUS_LABEL, c.contemplationStatus)} />
        <InfoField label="Crédito na contemplação" value={money(c.creditAtContemplation)} />
        <InfoField label="Crédito atualizado" value={money(c.updatedCredit)} />
        <InfoField label="Lance pago" value={money(c.bidPaid)} />
        <InfoField label="Lance embutido" value={money(c.embeddedBid)} />
        <InfoField label="Saldo devedor" value={money(c.outstandingBalance)} />
        <InfoField label="Parcelas restantes" value={c.remainingInstallments !== null ? String(c.remainingInstallments) : null} />
        <InfoField label="Transferência" value={labelOf(TRANSFER_STATUS_LABEL, c.transferStatus)} />
        <InfoField label="Utilização do crédito" value={labelOf(USAGE_STATUS_LABEL, c.usageStatus)} />
      </div>

      <div className="mt-5 border-t border-black/10 pt-4">
        {alerts.length === 0 ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-success">
            <ShieldCheck className="h-4 w-4" /> Nenhuma pendência de validação encontrada.
          </p>
        ) : (
          <>
            <p className="mb-2 text-xs font-bold uppercase text-card-beige-muted-foreground">Pendências para validar a operação</p>
            <ul className="space-y-1.5">
              {alerts.map((a) => (
                <li
                  key={a.code}
                  className={`flex items-start gap-2 rounded-xl border-l-4 bg-black/5 px-3 py-2 text-sm text-foreground ${
                    a.severity === "critical" ? "border-l-destructive" : "border-l-warning"
                  }`}
                >
                  {a.severity === "critical" ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  ) : (
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-card-beige-muted-foreground" />
                  )}
                  {a.message}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-3 text-[11px] text-card-beige-muted-foreground">
          A cota contemplada não é dinheiro disponível: a utilização do crédito depende da validação, da transferência e das regras da
          administradora. Anexar a ata, a declaração e a aprovação da transferência fica disponível na próxima fase (Documentos e Transferências).
        </p>
      </div>
    </section>
  );
}
