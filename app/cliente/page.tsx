import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { PortalRequests } from "@/components/client-portal/portal-requests";
import { getPortalLetters, getPortalRequests, getPortalSubmissions, getPortalUploadPrefix } from "@/lib/data/client-portal";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { STATEMENT_SOURCE_LABEL, labelOf } from "@/lib/utils/credit-letter-labels";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

export default async function ClientePage() {
  const [letters, requests, submissions, prefix] = await Promise.all([getPortalLetters(), getPortalRequests(), getPortalSubmissions(), getPortalUploadPrefix()]);

  return (
    <>
      <section>
        <h1 className="text-h1 font-bold tracking-[-0.04em] text-foreground">Minhas cartas</h1>
        <p className="mt-1 text-body-sm text-muted-foreground">Suas cartas de crédito de consórcio, com a situação e os valores registrados.</p>
      </section>

      {letters.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center text-body-sm text-card-beige-muted-foreground">
          Nenhuma carta disponível no momento.
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {letters.map((l) => (
            <li key={l.id}>
              <Link
                href={`/cliente/cartas/${l.id}`}
                className="card-premium block h-full rounded-2xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/70"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{l.category ?? "Consórcio"}</p>
                    <p className="text-sm font-bold text-foreground">{l.administratorName ?? "Administradora"}</p>
                    <p className="text-xs text-card-beige-muted-foreground">
                      {l.groupNumber ? `Grupo ${l.groupNumber}` : ""}{l.quotaNumber ? ` · Cota ${l.quotaNumber}` : ""}
                    </p>
                  </div>
                  <span className="rounded-full border border-black/15 px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                    {l.contemplated ? "Contemplada" : "Não contemplada"}
                  </span>
                </div>
                <p className="mt-4 text-[10px] font-bold uppercase text-card-beige-muted-foreground">Crédito</p>
                <p className="text-xl font-bold tabular-nums text-foreground">{l.creditAmount === null ? "—" : <AnimatedNumber value={formatCurrencyBRL(l.creditAmount)} />}</p>
                <p className="mt-2 text-xs text-card-beige-muted-foreground">
                  {l.statement
                    ? `Valores conforme ${labelOf(STATEMENT_SOURCE_LABEL, l.statement.source).toLowerCase()} de ${formatDate(l.statement.referenceDate)}`
                    : "Ainda sem extrato registrado"}
                </p>
                <p className="mt-2 text-xs font-semibold text-foreground">{l.journey.summary}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                  Ver detalhes <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <PortalRequests prefix={prefix} requests={requests} submissions={submissions} today={todayInBrasilia()} />
    </>
  );
}
