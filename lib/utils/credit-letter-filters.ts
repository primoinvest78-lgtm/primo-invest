/**
 * Filtros, busca e ordenação da Carteira de Cartas — funções puras (testadas em
 * lib/supabase/__tests__/credit-letter-filters.test.ts).
 */

export type CreditLetterRow = {
  id: string;
  clientName: string | null;
  clientId: string | null;
  clientDocument: string | null;
  administratorName: string | null;
  consortiumType: string | null;
  contractNumber: string | null;
  groupNumber: string | null;
  quotaNumber: string | null;
  quotaIdentifier: string | null;
  assetDescription: string | null;
  status: string;
  creditAmount: number | null;
  paidInstallments: number;
  totalInstallments: number;
  isContemplated: boolean;
  isCurrent: boolean;
  financialDataStale: boolean;
  lastUpdate: string;
  responsibleName: string | null;
  latestStatement: { updatedCredit: number | null; outstandingBalance: number | null } | null;
  transferPending?: boolean;
  documentationIncomplete?: boolean;
  isClosed?: boolean;
};

export type CreditLetterFilters = {
  search: string;
  administrator: string;
  category: string;
  clientId: string;
  status: string;
  contemplation: "all" | "yes" | "no";
  financial: "all" | "stale" | "ok";
  /** Situação operacional (especificação §6). */
  operational: "all" | "transfer_pending" | "documentation_incomplete" | "closed";
  /** Por padrão a carteira mostra só cartas vigentes (sem transferidas/canceladas). */
  includeNotCurrent: boolean;
};

export const DEFAULT_CREDIT_LETTER_FILTERS: CreditLetterFilters = {
  search: "",
  administrator: "all",
  category: "all",
  clientId: "all",
  status: "all",
  contemplation: "all",
  financial: "all",
  operational: "all",
  includeNotCurrent: false,
};

export type CreditLetterSortKey =
  | "client" | "administrator" | "credit" | "updatedCredit" | "balance" | "progress" | "lastUpdate";

const onlyDigits = (v: string) => v.replace(/\D/g, "");
const fold = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function hasActiveCreditLetterFilters(f: CreditLetterFilters): boolean {
  return (
    f.search.trim() !== "" ||
    f.administrator !== "all" ||
    f.category !== "all" ||
    f.clientId !== "all" ||
    f.status !== "all" ||
    f.contemplation !== "all" ||
    f.financial !== "all" ||
    f.operational !== "all" ||
    f.includeNotCurrent
  );
}

export function matchesSearch(row: CreditLetterRow, search: string): boolean {
  const term = fold(search.trim());
  if (!term) return true;
  const text = fold(
    [row.clientName, row.administratorName, row.contractNumber, row.groupNumber, row.quotaNumber,
      row.quotaIdentifier, row.assetDescription, row.consortiumType, row.responsibleName]
      .filter(Boolean)
      .join(" "),
  );
  if (text.includes(term)) return true;
  // CPF/CNPJ com ou sem pontuação.
  const digits = onlyDigits(search);
  return digits.length >= 3 && onlyDigits(row.clientDocument ?? "").includes(digits);
}

export function applyCreditLetterFilters<T extends CreditLetterRow>(rows: T[], f: CreditLetterFilters): T[] {
  return rows.filter((r) => {
    // Um filtro explícito de situação também mostra transferidas/canceladas.
    if (!f.includeNotCurrent && !r.isCurrent && f.status === "all") return false;
    if (!matchesSearch(r, f.search)) return false;
    if (f.administrator !== "all" && (r.administratorName ?? "") !== f.administrator) return false;
    if (f.category !== "all" && (r.consortiumType ?? "") !== f.category) return false;
    if (f.clientId !== "all" && (r.clientId ?? "none") !== f.clientId) return false;
    if (f.status !== "all" && r.status !== f.status) return false;
    if (f.contemplation === "yes" && !r.isContemplated) return false;
    if (f.contemplation === "no" && r.isContemplated) return false;
    if (f.financial === "stale" && !r.financialDataStale) return false;
    if (f.financial === "ok" && r.financialDataStale) return false;
    if (f.operational === "transfer_pending" && !r.transferPending) return false;
    if (f.operational === "documentation_incomplete" && !r.documentationIncomplete) return false;
    if (f.operational === "closed" && !r.isClosed) return false;
    return true;
  });
}

function progress(r: CreditLetterRow): number {
  return r.totalInstallments > 0 ? r.paidInstallments / r.totalInstallments : 0;
}

export function sortCreditLetters<T extends CreditLetterRow>(rows: T[], key: CreditLetterSortKey, dir: "asc" | "desc"): T[] {
  const sign = dir === "asc" ? 1 : -1;
  const value = (r: CreditLetterRow): string | number | null => {
    switch (key) {
      case "client": return r.clientName ? fold(r.clientName) : null;
      case "administrator": return r.administratorName ? fold(r.administratorName) : null;
      case "credit": return r.creditAmount;
      case "updatedCredit": return r.latestStatement?.updatedCredit ?? null;
      case "balance": return r.latestStatement?.outstandingBalance ?? null;
      case "progress": return progress(r);
      case "lastUpdate": return r.lastUpdate;
    }
  };
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    // Sem valor vai sempre para o fim, nos dois sentidos.
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    if (va < vb) return -1 * sign;
    if (va > vb) return 1 * sign;
    return 0;
  });
}

export function paginate<T>(rows: T[], page: number, pageSize: number): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  return { items: rows.slice((current - 1) * pageSize, current * pageSize), page: current, pages };
}
