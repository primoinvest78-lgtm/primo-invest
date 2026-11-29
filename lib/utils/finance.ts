/**
 * Cálculos do Financeiro da Primo Invest (Etapa 4) — funções puras, sem
 * banco, usadas pelo painel, pelas telas e pelos testes
 * (lib/supabase/__tests__/finance.test.ts). Datas sempre "AAAA-MM-DD".
 *
 * Realizado = lançamento BAIXADO (conta pela data e valor da baixa).
 * Previsto  = lançamento em aberto (conta pelo vencimento e valor previsto).
 * Cancelado não entra em nada.
 */

export type FinanceKind = "income" | "expense";
export type FinanceStatus = "planned" | "settled" | "cancelled";

export type FinanceAccount = {
  id: string;
  name: string;
  kind: "bank" | "cash" | "investment";
  bankName: string | null;
  openingBalance: number;
  openingDate: string;
  isActive: boolean;
};

export type FinanceCategory = {
  id: string;
  kind: FinanceKind;
  name: string;
  isActive: boolean;
  suggested: boolean;
};

export type FinanceEntry = {
  id: string;
  kind: FinanceKind;
  description: string;
  categoryId: string;
  categoryName: string;
  accountId: string | null;
  accountName: string | null;
  amount: number;
  dueDate: string;
  status: FinanceStatus;
  settledOn: string | null;
  settledAmount: number | null;
  counterparty: string | null;
  clientId: string | null;
  contractId: string | null;
  documentId: string | null;
  recurrenceGroupId: string | null;
  recurrenceIndex: number | null;
  notes: string | null;
  cancelReason: string | null;
  createdAt: string;
};

export const KIND_LABEL: Record<FinanceKind, string> = { income: "Receita", expense: "Despesa" };
export const STATUS_LABEL: Record<FinanceStatus, string> = { planned: "Em aberto", settled: "Baixado", cancelled: "Cancelado" };
export const ACCOUNT_KIND_LABEL: Record<FinanceAccount["kind"], string> = { bank: "Banco", cash: "Caixa", investment: "Aplicação" };

const MONTHS_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function monthKey(date: string): string {
  return date.slice(0, 7);
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-");
  return `${MONTHS_PT[Number(m) - 1]}/${y.slice(2)}`;
}

/** Soma meses a uma data mantendo o dia (31/01 + 1 mês = 28 ou 29/02). */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const nd = Math.min(d, last);
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}

export function addDays(date: string, n: number): string {
  const t = Date.parse(`${date}T12:00:00Z`) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Últimos N meses até o mês de `today`, do mais antigo ao mais novo. */
export function lastMonths(today: string, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(monthKey(addMonths(`${monthKey(today)}-01`, -i)));
  return out;
}

export function realizedValue(e: FinanceEntry): number {
  return e.status === "settled" ? Number(e.settledAmount ?? e.amount) : 0;
}

/** Valor com sinal: receita positiva, despesa negativa. */
export function signed(e: Pick<FinanceEntry, "kind">, value: number): number {
  return e.kind === "income" ? value : -value;
}

/** Saldo de uma conta: saldo inicial + baixas desde a data inicial. */
export function accountBalance(account: FinanceAccount, entries: FinanceEntry[], until?: string): number {
  let total = Number(account.openingBalance);
  for (const e of entries) {
    if (e.status !== "settled" || e.accountId !== account.id || !e.settledOn) continue;
    if (e.settledOn < account.openingDate) continue;
    if (until && e.settledOn > until) continue;
    total += signed(e, realizedValue(e));
  }
  return round(total);
}

export function totalBalance(accounts: FinanceAccount[], entries: FinanceEntry[], until?: string): number {
  return round(accounts.filter((a) => a.isActive).reduce((s, a) => s + accountBalance(a, entries, until), 0));
}

export type MonthPoint = {
  key: string;
  label: string;
  income: number;
  expense: number;
  result: number;
  plannedIncome: number;
  plannedExpense: number;
};

/** Série mensal: realizado pela data da baixa, previsto pelo vencimento. */
export function monthlySeries(entries: FinanceEntry[], months: string[]): MonthPoint[] {
  const map = new Map(months.map((k) => [k, { key: k, label: monthLabel(k), income: 0, expense: 0, result: 0, plannedIncome: 0, plannedExpense: 0 }]));
  for (const e of entries) {
    if (e.status === "settled" && e.settledOn) {
      const p = map.get(monthKey(e.settledOn));
      if (p) {
        if (e.kind === "income") p.income += realizedValue(e);
        else p.expense += realizedValue(e);
      }
    } else if (e.status === "planned") {
      const p = map.get(monthKey(e.dueDate));
      if (p) {
        if (e.kind === "income") p.plannedIncome += Number(e.amount);
        else p.plannedExpense += Number(e.amount);
      }
    }
  }
  return months.map((k) => {
    const p = map.get(k)!;
    return {
      ...p,
      income: round(p.income),
      expense: round(p.expense),
      result: round(p.income - p.expense),
      plannedIncome: round(p.plannedIncome),
      plannedExpense: round(p.plannedExpense),
    };
  });
}

/** Realizado por categoria (maior primeiro). */
export function byCategory(entries: FinanceEntry[], kind: FinanceKind): { name: string; total: number }[] {
  const map = new Map<string, number>();
  for (const e of entries) {
    if (e.kind !== kind || e.status !== "settled") continue;
    map.set(e.categoryName, (map.get(e.categoryName) ?? 0) + realizedValue(e));
  }
  return [...map.entries()].map(([name, total]) => ({ name, total: round(total) })).sort((a, b) => b.total - a.total);
}

export function isOverdue(e: FinanceEntry, today: string): boolean {
  return e.status === "planned" && e.dueDate < today;
}

export function dueWithin(entries: FinanceEntry[], today: string, days: number, kind?: FinanceKind): FinanceEntry[] {
  const limit = addDays(today, days);
  return entries
    .filter((e) => e.status === "planned" && e.dueDate >= today && e.dueDate <= limit && (!kind || e.kind === kind))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Saldo projetado semana a semana: saldo de hoje + lançamentos em aberto (atrasados entram na 1ª semana). */
export function projection(accounts: FinanceAccount[], entries: FinanceEntry[], today: string, weeks = 13): { label: string; balance: number }[] {
  let balance = totalBalance(accounts, entries, today);
  const out: { label: string; balance: number }[] = [{ label: "Hoje", balance }];
  for (let w = 0; w < weeks; w++) {
    const from = addDays(today, w * 7 + 1);
    const to = addDays(today, (w + 1) * 7);
    for (const e of entries) {
      if (e.status !== "planned") continue;
      const inWeek = (e.dueDate >= from && e.dueDate <= to) || (w === 0 && e.dueDate <= to && e.dueDate < from);
      if (inWeek) balance += signed(e, Number(e.amount));
    }
    const [, m, d] = to.split("-");
    out.push({ label: `${d}/${m}`, balance: round(balance) });
  }
  return out;
}

/** Entradas e saídas realizadas num intervalo [from, to]. */
export function periodTotals(entries: FinanceEntry[], from: string, to: string): { income: number; expense: number; result: number } {
  let income = 0;
  let expense = 0;
  for (const e of entries) {
    if (e.status !== "settled" || !e.settledOn || e.settledOn < from || e.settledOn > to) continue;
    if (e.kind === "income") income += realizedValue(e);
    else expense += realizedValue(e);
  }
  return { income: round(income), expense: round(expense), result: round(income - expense) };
}

/** Variação percentual (null quando a base é zero). */
export function variation(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
