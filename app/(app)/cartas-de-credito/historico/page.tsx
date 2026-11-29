import { History, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { LetterPicker } from "@/components/credit-letters/statements/letter-picker";
import { BackLink } from "@/components/ui/back-link";
import { auditActionLabel } from "@/lib/admin/audit-labels";
import { getCreditLetterHistory } from "@/lib/data/credit-letter-history";
import { requireActiveMembership } from "@/lib/supabase/session";
import { EVENT_LABEL } from "@/lib/utils/credit-letter-history";
import { formatDate, formatDateTime } from "@/lib/utils/format";

export default async function HistoricoAuditoriaPage({ searchParams }: { searchParams: Promise<{ carta?: string }> }) {
  const { carta } = await searchParams;
  const { organizationId, permissions } = await requireActiveMembership();
  const probe = await getCreditLetterHistory(organizationId, permissions, null);
  const selected = carta ? probe.letters.find((l) => l.id === carta) ?? null : null;
  const { letters, events, audit } = selected ? await getCreditLetterHistory(organizationId, permissions, selected.id) : probe;
  const nameById = new Map(letters.map((l) => [l.id, l.clientName ?? "Sem cliente"]));
  const options = letters.map((l) => ({
    id: l.id,
    label: `${l.clientName ?? "Sem cliente"} · ${l.administratorName ?? "—"}${l.groupNumber ? ` · Grupo ${l.groupNumber}` : ""}${l.quotaNumber ? ` · Cota ${l.quotaNumber}` : ""}`,
  }));

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Histórico e Auditoria</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            O que aconteceu em cada carta e cada alteração registrada pelo banco — quem fez, quando, o valor anterior e o novo. Nada aqui pode
            ser editado ou apagado.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>

      <LetterPicker options={options} selectedId={selected?.id ?? null} basePath="/cartas-de-credito/historico" />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="card-premium space-y-3 rounded-2xl p-5">
          <h2 className="flex items-center gap-2 text-h2 font-bold text-foreground"><History className="h-5 w-5" /> Histórico ({events.length})</h2>
          {events.length === 0 ? (
            <p className="text-xs text-card-beige-muted-foreground">Nenhum evento registrado.</p>
          ) : (
            <ol className="space-y-2">
              {events.map((e) => (
                <li key={e.id} className="rounded-xl border border-black/10 bg-black/5 px-3 py-2 transition-colors hover:border-primary/50">
                  <p className="text-sm font-semibold text-foreground">{EVENT_LABEL[e.eventType] ?? "Registro"}</p>
                  <p className="text-xs text-card-beige-muted-foreground">
                    {formatDate(e.eventDate)}
                    {!selected ? (
                      <>
                        {" · "}
                        <Link href={`/cartas-de-credito/historico?carta=${e.contractId}`} className="font-semibold text-accent hover:underline">
                          {nameById.get(e.contractId) ?? "carta"}
                        </Link>
                      </>
                    ) : null}
                    {e.description ? ` · ${e.description}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card-premium space-y-3 rounded-2xl p-5">
          <h2 className="flex items-center gap-2 text-h2 font-bold text-foreground">
            <ShieldCheck className="h-5 w-5" /> Auditoria de alterações{audit ? ` (${audit.length})` : ""}
          </h2>
          {audit === null ? (
            <p className="text-xs text-card-beige-muted-foreground">
              A auditoria completa é visível para administrador, gestor e compliance. O histórico ao lado continua disponível para todos.
            </p>
          ) : audit.length === 0 ? (
            <p className="text-xs text-card-beige-muted-foreground">Nenhuma alteração registrada.</p>
          ) : (
            <ol className="space-y-2">
              {audit.map((a) => (
                <li key={a.id} className="rounded-xl border border-black/10 bg-black/5 px-3 py-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="text-sm font-semibold text-foreground">
                      {auditActionLabel(a.action)} · {a.tableLabel}
                      {!selected && a.contractId ? (
                        <>
                          {" · "}
                          <Link href={`/cartas-de-credito/historico?carta=${a.contractId}`} className="font-semibold text-accent hover:underline">
                            {nameById.get(a.contractId) ?? "carta"}
                          </Link>
                        </>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-card-beige-muted-foreground">{formatDateTime(a.createdAt)} · {a.userName}</p>
                  </div>
                  {a.changes.length ? (
                    <dl className="mt-1.5 space-y-0.5 text-xs">
                      {a.changes.slice(0, 8).map((c) => (
                        <div key={c.field} className="flex flex-wrap gap-x-1.5">
                          <dt className="font-semibold text-foreground">{c.label}:</dt>
                          <dd className="min-w-0 break-words text-card-beige-muted-foreground">
                            {a.action === "INSERT" ? c.after : a.action === "DELETE" ? c.before : <>{c.before} → <span className="text-foreground">{c.after}</span></>}
                          </dd>
                        </div>
                      ))}
                      {a.changes.length > 8 ? <p className="text-[11px] text-card-beige-muted-foreground">+ {a.changes.length - 8} campo(s)</p> : null}
                    </dl>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
