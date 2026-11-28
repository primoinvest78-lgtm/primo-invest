import { ArrowRight, ExternalLink } from "lucide-react";
import Link from "next/link";

import { OpenCreditForm } from "@/components/credit-letters/post-contemplation/open-credit-form";
import { BackLink } from "@/components/ui/back-link";
import { CREDIT_STATUS_LABEL } from "@/lib/consortium-engine/credit";
import { getPostContemplation } from "@/lib/data/credit-letter-post-contemplation";
import { requireActiveMembership } from "@/lib/supabase/session";
import { CONTEMPLATION_STATUS_LABEL, TRANSFER_STATUS_LABEL, labelOf } from "@/lib/utils/credit-letter-labels";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

function letterLine(l: { administratorName: string | null; groupNumber: string | null; quotaNumber: string | null }) {
  return `${l.administratorName ?? "—"}${l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}${l.quotaNumber ? ` · Cota ${l.quotaNumber}` : ""}`;
}

export default async function PosContemplacaoPage() {
  const { organizationId, role } = await requireActiveMembership();
  const { ready, waiting, engineWithoutCredit, tracked } = await getPostContemplation(organizationId);
  const canEdit = role !== "viewer";
  const empty = !ready.length && !waiting.length && !engineWithoutCredit.length && !tracked.length;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Pós-Contemplação</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Do crédito contemplado ao crédito utilizado: documentos exigidos, garantias, aprovação, liberação e uso. Contemplação não é
            crédito liberado — cada passo é registrado e decidido por uma pessoa.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>

      {empty ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhuma carta em pós-contemplação. O acompanhamento começa quando a contemplação é confirmada pela administradora (declaração
            vinculada em <Link href="/cartas-de-credito/documentos" className="font-semibold text-accent hover:underline">Documentos</Link>).
            A conferência de apuração não abre crédito.
          </p>
        </div>
      ) : null}

      {tracked.length ? (
        <section className="space-y-3">
          <h2 className="text-h2 font-bold text-foreground">Em acompanhamento ({tracked.length})</h2>
          <ul className="space-y-3">
            {tracked.map(({ operation: o, letter, origin, pendingRequirements, pendingGuarantees, transferStatus }) => (
              <li key={o.id} className="card-premium rounded-2xl p-5 transition-all duration-200 hover:-translate-y-0.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground">{letter?.clientName ?? "Sem cliente"}</p>
                    <p className="text-xs text-card-beige-muted-foreground">{letter ? letterLine(letter) : "—"}</p>
                    <p className="mt-1 text-[11px] text-card-beige-muted-foreground">
                      Origem: {origin === "DOCUMENTED" ? "contemplação confirmada pela administradora" : "contemplação conferida no conferência de apuração"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-black/15 px-2.5 py-0.5 text-[11px] font-bold text-foreground">{CREDIT_STATUS_LABEL[o.status]}</span>
                    <Link
                      href={`/cartas-de-credito/pos-contemplacao/${o.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-card"
                    >
                      Abrir acompanhamento <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    ["Crédito atualizado", formatCurrencyBRL(o.updatedCredit)],
                    ["Lance embutido", formatCurrencyBRL(o.embeddedBidAmount)],
                    ["Crédito líquido", formatCurrencyBRL(o.netAvailableCredit)],
                    ["Utilizado", formatCurrencyBRL(o.usedCredit)],
                    ["Saldo do crédito", formatCurrencyBRL(o.remainingCredit)],
                    ["Pendências", `${pendingRequirements} requisito(s) · ${pendingGuarantees} garantia(s)`],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</dt>
                      <dd className="font-semibold tabular-nums text-foreground">{value}</dd>
                    </div>
                  ))}
                </dl>
                {transferStatus && !["CONFIRMED", "NOT_APPLICABLE"].includes(transferStatus) ? (
                  <p className="mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
                    Transferência da cota: <strong>{labelOf(TRANSFER_STATUS_LABEL, transferStatus)}</strong>. O crédito só pode ser aprovado depois
                    da transferência confirmada pela administradora.{" "}
                    <Link href="/cartas-de-credito/transferencias" className="font-semibold text-accent hover:underline">Transferências</Link>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {ready.length ? (
        <section className="space-y-3">
          <h2 className="text-h2 font-bold text-foreground">Prontas para abrir o acompanhamento ({ready.length})</h2>
          <ul className="space-y-3">
            {ready.map((r) => (
              <li key={r.contemplationId} className="card-premium space-y-3 rounded-2xl p-5">
                <div>
                  <p className="text-sm font-bold text-foreground">{r.letter.clientName ?? "Sem cliente"}</p>
                  <p className="text-xs text-card-beige-muted-foreground">
                    {letterLine(r.letter)} · contemplada em {formatDate(r.contemplationDate)} · crédito{" "}
                    {r.creditAtContemplation === null ? "—" : formatCurrencyBRL(r.creditAtContemplation)}
                    {r.updatedCredit === null ? "" : ` · atualizado ${formatCurrencyBRL(r.updatedCredit)}`}
                    {r.embeddedBid ? ` · lance embutido ${formatCurrencyBRL(r.embeddedBid)}` : ""}
                  </p>
                </div>
                <OpenCreditForm contemplationId={r.contemplationId} contractId={r.letter.id} canEdit={canEdit} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {waiting.length ? (
        <section className="space-y-3">
          <h2 className="text-h2 font-bold text-foreground">Aguardando confirmação da administradora ({waiting.length})</h2>
          <ul className="space-y-2">
            {waiting.map((w) => (
              <li key={w.letter.id} className="card-premium flex flex-wrap items-center justify-between gap-2 rounded-2xl px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">{w.letter.clientName ?? "Sem cliente"}</p>
                  <p className="text-xs text-card-beige-muted-foreground">
                    {labelOf(CONTEMPLATION_STATUS_LABEL, w.contemplationStatus)} · ata {w.hasMinutes ? "vinculada" : "pendente"} · declaração{" "}
                    {w.hasDeclaration ? "vinculada" : "pendente"}
                  </p>
                </div>
                <Link href={`/cartas-de-credito/documentos?carta=${w.letter.id}`} className="text-xs font-semibold text-accent hover:underline">
                  Vincular evidências
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {engineWithoutCredit.length ? (
        <section className="space-y-3">
          <h2 className="text-h2 font-bold text-foreground">Conferidas no motor, sem acompanhamento ({engineWithoutCredit.length})</h2>
          <ul className="space-y-2">
            {engineWithoutCredit.map((e) => (
              <li key={e.contemplationId} className="card-premium flex flex-wrap items-center justify-between gap-2 rounded-2xl px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">{e.letter.clientName ?? "Sem cliente"}</p>
                  <p className="text-xs text-card-beige-muted-foreground">{letterLine(e.letter)} · cota {e.quotaNumber} no motor</p>
                </div>
                <Link href={`/consorcios/motor/assembleias/${e.assemblyId}`} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                  <ExternalLink className="h-3.5 w-3.5" /> Abrir o crédito na assembleia do motor
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
