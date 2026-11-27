"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, FilePlus2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { ContractDeleteDialog } from "@/components/consortiums/contract-delete-dialog";
import { ContractEditDialog } from "@/components/consortiums/contract-edit-dialog";
import type { CreditLetter, TeamMember } from "@/lib/data/credit-letters";
import { CONTRACT_STATUS_VARIANT, contractStatusLabel } from "@/lib/utils/consortium-helpers";
import { paginate, sortCreditLetters, type CreditLetterSortKey } from "@/lib/utils/credit-letter-filters";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

const PAGE_SIZE = 20;

function SortHeader({
  label,
  sortKey,
  current,
  dir,
  onSort,
  align = "left",
}: {
  label: string;
  sortKey: CreditLetterSortKey;
  current: CreditLetterSortKey;
  dir: "asc" | "desc";
  onSort: (key: CreditLetterSortKey) => void;
  align?: "left" | "right";
}) {
  const active = current === sortKey;
  return (
    <th className={`px-3 py-3 ${align === "right" ? "text-right" : "text-left"}`} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 text-label font-bold uppercase transition-colors hover:text-foreground ${
          active ? "text-foreground" : "text-card-beige-muted-foreground"
        }`}
      >
        {label}
        {active ? (dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : null}
      </button>
    </th>
  );
}

function Th({ children, align = "left" }: { children: React.ReactNode; align?: "left" | "right" }) {
  return (
    <th className={`px-3 py-3 text-label font-bold uppercase text-card-beige-muted-foreground ${align === "right" ? "text-right" : "text-left"}`}>
      {children}
    </th>
  );
}

/** Valor que veio de extrato: mostra a data de referência embaixo; sem extrato, "sem extrato". */
function StatementValue({ value, letter }: { value: number | null | undefined; letter: CreditLetter }) {
  if (value === null || value === undefined) {
    return <span className="text-xs text-card-beige-muted-foreground">sem extrato</span>;
  }
  return (
    <div className="text-right">
      <p className="font-semibold tabular-nums text-foreground">{formatCurrencyBRL(value)}</p>
      <p className={`text-[11px] ${letter.financialDataStale ? "text-destructive" : "text-card-beige-muted-foreground"}`}>
        em {formatDate(letter.latestStatement?.referenceDate ?? null)}
      </p>
    </div>
  );
}

export function ContractsTable({
  letters,
  clients,
  team,
  total,
}: {
  letters: CreditLetter[];
  clients: { id: string; fullName: string }[];
  team: TeamMember[];
  total: number;
}) {
  const [sortKey, setSortKey] = useState<CreditLetterSortKey>("lastUpdate");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  // Filtro novo volta para a primeira página.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setPage(1), [letters]);

  const sorted = useMemo(() => sortCreditLetters(letters, sortKey, dir), [letters, sortKey, dir]);
  const { items, page: current, pages } = paginate(sorted, page, PAGE_SIZE);

  function onSort(key: CreditLetterSortKey) {
    if (key === sortKey) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setDir(key === "client" || key === "administrator" ? "asc" : "desc");
    }
  }

  const sortProps = { current: sortKey, dir, onSort };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-h2 font-bold text-foreground">Cartas</h3>
        <p className="text-xs text-card-beige-muted-foreground">
          {letters.length === total ? `${total} ${total === 1 ? "carta" : "cartas"}` : `${letters.length} de ${total} cartas`}
        </p>
      </div>

      <div className="card-premium overflow-x-auto rounded-2xl">
        <table className="w-full min-w-[1160px] text-sm">
          <thead>
            <tr className="border-b border-black/10 bg-black/5">
              <SortHeader label="Cliente" sortKey="client" {...sortProps} />
              <SortHeader label="Administradora" sortKey="administrator" {...sortProps} />
              <Th>Grupo · Cota</Th>
              <SortHeader label="Crédito" sortKey="credit" align="right" {...sortProps} />
              <SortHeader label="Valor atualizado" sortKey="updatedCredit" align="right" {...sortProps} />
              <SortHeader label="Saldo devedor" sortKey="balance" align="right" {...sortProps} />
              <SortHeader label="Parcelas" sortKey="progress" {...sortProps} />
              <Th>Situação</Th>
              <SortHeader label="Atualização" sortKey="lastUpdate" {...sortProps} />
              <Th>Responsável</Th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-10 text-center text-body-sm text-card-beige-muted-foreground">
                  Nenhuma carta encontrada com esses filtros.
                </td>
              </tr>
            ) : (
              items.map((l) => {
                const remaining = Math.max(l.totalInstallments - l.paidInstallments, 0);
                const pct = l.totalInstallments > 0 ? Math.min((l.paidInstallments / l.totalInstallments) * 100, 100) : 0;
                return (
                  <tr
                    key={l.id}
                    className="group border-b border-black/10 border-l-2 border-l-transparent transition-all duration-200 last:border-b-0 hover:border-l-primary hover:bg-black/5"
                  >
                    <td className="px-3 py-3">
                      <Link href={`/consorcios/contratos/${l.id}`} className="flex items-center gap-1 font-semibold text-foreground hover:text-primary">
                        {l.clientName ?? "Sem cliente vinculado"}
                        <ChevronRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                      </Link>
                      <p className="text-xs text-card-beige-muted-foreground">{l.contractNumber ? `Contrato ${l.contractNumber}` : "Sem nº de contrato"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-foreground">{l.administratorName ?? "—"}</p>
                      <p className="text-xs text-card-beige-muted-foreground">{l.consortiumType ?? "Categoria não informada"}</p>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-foreground">
                      {l.groupNumber || l.quotaNumber ? `${l.groupNumber ?? "—"} · ${l.quotaNumber ?? "—"}` : <span className="text-card-beige-muted-foreground">—</span>}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums text-foreground">{formatCurrencyBRL(l.creditAmount)}</td>
                    <td className="px-3 py-3 text-right"><StatementValue value={l.latestStatement?.updatedCredit} letter={l} /></td>
                    <td className="px-3 py-3 text-right"><StatementValue value={l.latestStatement?.outstandingBalance} letter={l} /></td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-black/10">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="whitespace-nowrap text-xs tabular-nums text-card-beige-muted-foreground">
                          {l.paidInstallments} pagas · {remaining} restantes
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Badge variant={CONTRACT_STATUS_VARIANT[l.status] ?? "outline"}>{contractStatusLabel(l.status)}</Badge>
                        <span className={`text-[11px] font-medium ${l.isContemplated ? "text-success" : "text-card-beige-muted-foreground"}`}>
                          {l.isContemplated ? "Contemplada" : "Não contemplada"}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-card-beige-muted-foreground">{formatDate(l.lastUpdate)}</td>
                    <td className="px-3 py-3 text-xs text-foreground">{l.responsibleName ?? <span className="text-card-beige-muted-foreground">—</span>}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-2.5">
                        <Link
                          href={`/consorcios/contratos/${l.id}?aba=extratos&novo=1`}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-primary/50 bg-primary/15 px-2 py-1 text-[11px] font-bold text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                          title="Registrar extrato desta carta"
                        >
                          <FilePlus2 className="h-3.5 w-3.5" /> Extrato
                        </Link>
                        <ContractEditDialog contract={l} clients={clients} team={team} />
                        <ContractDeleteDialog contract={l} />
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 ? (
        <nav className="flex items-center justify-end gap-2 text-xs" aria-label="Páginas da carteira">
          <button
            type="button"
            onClick={() => setPage(current - 1)}
            disabled={current <= 1}
            className="inline-flex items-center gap-1 rounded-lg border border-black/10 px-2.5 py-1.5 font-semibold text-foreground transition-colors hover:border-primary disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Anterior
          </button>
          <span className="tabular-nums text-card-beige-muted-foreground">Página {current} de {pages}</span>
          <button
            type="button"
            onClick={() => setPage(current + 1)}
            disabled={current >= pages}
            className="inline-flex items-center gap-1 rounded-lg border border-black/10 px-2.5 py-1.5 font-semibold text-foreground transition-colors hover:border-primary disabled:opacity-40"
          >
            Próxima <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}
