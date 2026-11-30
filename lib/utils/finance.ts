/**
 * Cálculos da Gestão Financeira da Primo Invest — funções puras, sem banco,
 * usadas pelo painel, pelas telas, pelos relatórios e pelos testes
 * (lib/supabase/__tests__/finance.test.ts). Datas sempre "AAAA-MM-DD".
 *
 * Duas fontes, nunca misturadas:
 * - REALIZADO = movimentações ATIVAS (pagamentos/recebimentos, inteiros ou
 *   parciais, e transferências), pela data e valor do dinheiro que mexeu.
 *   Transferência mexe no saldo das contas, nunca em receita ou despesa.
 * - PREVISTO = lançamentos em aberto, pelo vencimento e pelo valor que
 *   ainda falta (valor − já pago).
 * Cancelado e estornado não entram em nada.
 */

export type FinanceKind = "income" | "expense";
export type FinanceStatus = "planned" | "settled" | "cancelled";
export type FinanceNature = "fixed" | "variable" | "extraordinary" | "asset";
export type PaymentMethod =
  | "pix"
  | "boleto"
  | "transferencia"
  | "cartao_credito"
  | "cartao_debito"
  | "dinheiro"
  | "debito_automatico"
  | "outro";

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
  defaultNature: FinanceNature | null;
};

export type FinanceCostCenter = {
  id: string;
  name: string;
  isActive: boolean;
  suggested: boolean;
};

export type FinanceAllocation = { costCenterId: string; share: number };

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
  competenceDate: string;
  nature: FinanceNature | null;
  paymentMethod: PaymentMethod | null;
  status: FinanceStatus;
  settledOn: string | null;
  settledAmount: number | null;
  /** Soma dos pagamentos/recebimentos ATIVOS deste lançamento. */
  paidAmount: number;
  counterparty: string | null;
  clientId: string | null;
  contractId: string | null;
  documentId: string | null;
  recurrenceGroupId: string | null;
  recurrenceIndex: number | null;
  allocations: FinanceAllocation[];
  notes: string | null;
  cancelReason: string | null;
  createdAt: string;
};

export type FinanceMovement = {
  id: string;
  kind: "payment" | "transfer";
  entryId: string | null;
  transferGroupId: string | null;
  accountId: string;
  accountName: string;
  direction: "in" | "out";
  amount: number;
  movedOn: string;
  settlesEntry: boolean;
  method: PaymentMethod | null;
  status: "active" | "reversed";
  reverseReason: string | null;
  documentId: string | null;
  notes: string | null;
  createdAt: string;
  /** Do lançamento (só em pagamentos). */
  entryKind: FinanceKind | null;
  description: string;
  categoryId: string | null;
  categoryName: string | null;
  nature: FinanceNature | null;
};

export const KIND_LABEL: Record<FinanceKind, string> = { income: "Receita", expense: "Despesa" };
export const STATUS_LABEL: Record<FinanceStatus, string> = { planned: "Em aberto", settled: "Quitado", cancelled: "Cancelado" };
export const ACCOUNT_KIND_LABEL: Record<FinanceAccount["kind"], string> = { bank: "Banco", cash: "Caixa", investment: "Aplicação" };

export const NATURE_LABEL: Record<FinanceNature, string> = {
  fixed: "Fixa",
  variable: "Variável",
  extraordinary: "Extraordinária",
  asset: "Compra de bens",
};

export const NATURE_HINT: Record<FinanceNature, string> = {
  fixed: "Existe todo mês, mesmo vendendo menos (aluguel, sistemas, salários fixos).",
  variable: "Sobe e desce com o movimento (comissões, campanhas, taxas por venda).",
  extraordinary: "Fora do comum, não se repete (reforma, multa, gasto pontual).",
  asset: "Compra de um bem que fica na empresa (computador, móveis, equipamentos).",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  pix: "Pix",
  boleto: "Boleto",
  transferencia: "Transferência",
  cartao_credito: "Cartão de crédito",
  cartao_debito: "Cartão de débito",
  dinheiro: "Dinheiro",
  debito_automatico: "Débito automático",
  outro: "Outro",
};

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

/** Dias de `from` até `to` (negativo = `to` já passou). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Últimos N meses até o mês de `today`, do mais antigo ao mais novo. */
export function lastMonths(today: string, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(monthKey(addMonths(`${monthKey(today)}-01`, -i)));
  return out;
}

/** Valor efetivamente pago/recebido de um lançamento (0 se nada foi pago). */
export function realizedValue(e: Pick<FinanceEntry, "paidAmount">): number {
  return round(Number(e.paidAmount) || 0);
}

/** Quanto falta pagar/receber de um lançamento em aberto (0 se quitado ou cancelado). */
export function remaining(e: Pick<FinanceEntry, "status" | "amount" | "paidAmount">): number {
  if (e.status !== "planned") return 0;
  return Math.max(round(Number(e.amount) - (Number(e.paidAmount) || 0)), 0);
}

/** Valor com sinal: receita positiva, despesa negativa. */
export function signed(e: Pick<FinanceEntry, "kind">, value: number): number {
  return e.kind === "income" ? value : -value;
}

/** Pagamento/recebimento que conta no realizado. */
export function isRealizedPayment(m: FinanceMovement): boolean {
  return m.status === "active" && m.kind === "payment" && m.entryKind !== null;
}

function movementSigned(m: FinanceMovement): number {
  return m.direction === "in" ? Number(m.amount) : -Number(m.amount);
}

/* ---------- Situação do lançamento (como aparece na tela) ---------- */

export type EntryStage = "cancelled" | "paid" | "partial" | "overdue" | "due_soon" | "planned";

export const STAGE_TONE: Record<EntryStage, "muted" | "success" | "warning" | "danger" | "info"> = {
  cancelled: "muted",
  paid: "success",
  partial: "warning",
  overdue: "danger",
  due_soon: "warning",
  planned: "info",
};

/**
 * Situação calculada (ninguém precisa atualizar à mão):
 * cancelado → quitado → parcialmente → vencido → a vencer (até 7 dias) → previsto.
 */
export function entryStage(e: Pick<FinanceEntry, "status" | "paidAmount" | "dueDate">, today: string): EntryStage {
  if (e.status === "cancelled") return "cancelled";
  if (e.status === "settled") return "paid";
  if ((Number(e.paidAmount) || 0) > 0) return "partial";
  if (e.dueDate < today) return "overdue";
  if (e.dueDate <= addDays(today, 7)) return "due_soon";
  return "planned";
}

export function stageLabel(stage: EntryStage, kind: FinanceKind): string {
  const income = kind === "income";
  switch (stage) {
    case "cancelled":
      return "Cancelada";
    case "paid":
      return income ? "Recebida" : "Paga";
    case "partial":
      return income ? "Parcialmente recebida" : "Parcialmente paga";
    case "overdue":
      return income ? "Atrasada" : "Vencida";
    case "due_soon":
      return income ? "A receber" : "A vencer";
    default:
      return "Prevista";
  }
}

/* ---------- Divisão por centro de custo ---------- */

/**
 * Valores em reais de cada área a partir dos percentuais, somando
 * exatamente o valor do lançamento (os centavos que sobram do arredondamento
 * vão para as maiores frações).
 */
export function allocationAmounts(amount: number, allocations: FinanceAllocation[]): { costCenterId: string; amount: number }[] {
  if (allocations.length === 0) return [];
  const cents = Math.round(amount * 100);
  const raw = allocations.map((a) => ({ id: a.costCenterId, exact: (cents * a.share) / 100 }));
  const base = raw.map((r) => ({ id: r.id, c: Math.floor(r.exact), frac: r.exact - Math.floor(r.exact) }));
  let rest = cents - base.reduce((s, b) => s + b.c, 0);
  const order = [...base].sort((a, b) => b.frac - a.frac);
  for (const b of order) {
    if (rest <= 0) break;
    b.c += 1;
    rest -= 1;
  }
  return base.map((b) => ({ costCenterId: b.id, amount: b.c / 100 }));
}

/**
 * Percentuais (somando 100) a partir de valores em reais digitados na tela.
 * O último absorve a diferença de arredondamento.
 */
export function sharesFromAmounts(total: number, parts: { costCenterId: string; amount: number }[]): FinanceAllocation[] {
  const valid = parts.filter((p) => p.amount > 0);
  if (valid.length === 0 || !(total > 0)) return [];
  const out = valid.map((p) => ({ costCenterId: p.costCenterId, share: Math.round((p.amount / total) * 100 * 1e6) / 1e6 }));
  const sumOthers = out.slice(0, -1).reduce((s, p) => s + p.share, 0);
  out[out.length - 1].share = Math.round((100 - sumOthers) * 1e6) / 1e6;
  return out;
}

/* ---------- Saldos ---------- */

/** Saldo de uma conta: saldo inicial + movimentações ativas desde a data do saldo inicial. */
export function accountBalance(account: FinanceAccount, movements: FinanceMovement[], until?: string): number {
  let total = Number(account.openingBalance);
  for (const m of movements) {
    if (m.status !== "active" || m.accountId !== account.id) continue;
    if (m.movedOn < account.openingDate) continue;
    if (until && m.movedOn > until) continue;
    total += movementSigned(m);
  }
  return round(total);
}

export function totalBalance(accounts: FinanceAccount[], movements: FinanceMovement[], until?: string): number {
  return round(accounts.filter((a) => a.isActive).reduce((s, a) => s + accountBalance(a, movements, until), 0));
}

/** Saldo somado de todas as contas (ativas ou não) no fim do dia `date`; conta ainda não aberta vale zero. */
export function balanceAt(accounts: FinanceAccount[], movements: FinanceMovement[], date: string): number {
  return round(accounts.filter((a) => a.openingDate <= date).reduce((s, a) => s + accountBalance(a, movements, date), 0));
}

/* ---------- Séries e totais ---------- */

export type MonthPoint = {
  key: string;
  label: string;
  income: number;
  expense: number;
  result: number;
  plannedIncome: number;
  plannedExpense: number;
};

/** Série mensal: realizado pelas movimentações, previsto pelo que falta dos lançamentos em aberto. */
export function monthlySeries(entries: FinanceEntry[], movements: FinanceMovement[], months: string[]): MonthPoint[] {
  const map = new Map(months.map((k) => [k, { key: k, label: monthLabel(k), income: 0, expense: 0, result: 0, plannedIncome: 0, plannedExpense: 0 }]));
  for (const m of movements) {
    if (!isRealizedPayment(m)) continue;
    const p = map.get(monthKey(m.movedOn));
    if (!p) continue;
    if (m.entryKind === "income") p.income += Number(m.amount);
    else p.expense += Number(m.amount);
  }
  for (const e of entries) {
    const left = remaining(e);
    if (!left) continue;
    const p = map.get(monthKey(e.dueDate));
    if (!p) continue;
    if (e.kind === "income") p.plannedIncome += left;
    else p.plannedExpense += left;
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

/** Realizado por categoria (maior primeiro). Filtre as movimentações pelo período antes. */
export function byCategory(movements: FinanceMovement[], kind: FinanceKind): { name: string; total: number }[] {
  const map = new Map<string, number>();
  for (const m of movements) {
    if (!isRealizedPayment(m) || m.entryKind !== kind) continue;
    const name = m.categoryName ?? "Sem categoria";
    map.set(name, (map.get(name) ?? 0) + Number(m.amount));
  }
  return [...map.entries()].map(([name, total]) => ({ name, total: round(total) })).sort((a, b) => b.total - a.total);
}

/** Despesa realizada por tipo (fixa, variável, extraordinária, compra de bens, sem tipo). */
export function byNature(movements: FinanceMovement[]): { nature: FinanceNature | null; total: number }[] {
  const map = new Map<FinanceNature | null, number>();
  for (const m of movements) {
    if (!isRealizedPayment(m) || m.entryKind !== "expense") continue;
    map.set(m.nature, (map.get(m.nature) ?? 0) + Number(m.amount));
  }
  return [...map.entries()].map(([nature, total]) => ({ nature, total: round(total) })).sort((a, b) => b.total - a.total);
}

export function isOverdue(e: Pick<FinanceEntry, "status" | "dueDate">, today: string): boolean {
  return e.status === "planned" && e.dueDate < today;
}

export function dueWithin(entries: FinanceEntry[], today: string, days: number, kind?: FinanceKind): FinanceEntry[] {
  const limit = addDays(today, days);
  return entries
    .filter((e) => e.status === "planned" && e.dueDate >= today && e.dueDate <= limit && (!kind || e.kind === kind))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Saldo projetado semana a semana: saldo de hoje + o que falta dos lançamentos em aberto (atrasados entram na 1ª semana). */
export function projection(
  accounts: FinanceAccount[],
  entries: FinanceEntry[],
  movements: FinanceMovement[],
  today: string,
  weeks = 13,
): { label: string; balance: number }[] {
  let balance = totalBalance(accounts, movements, today);
  const out: { label: string; balance: number }[] = [{ label: "Hoje", balance }];
  for (let w = 0; w < weeks; w++) {
    const from = addDays(today, w * 7 + 1);
    const to = addDays(today, (w + 1) * 7);
    for (const e of entries) {
      const left = remaining(e);
      if (!left) continue;
      const inWeek = (e.dueDate >= from && e.dueDate <= to) || (w === 0 && e.dueDate < from);
      if (inWeek) balance += signed(e, left);
    }
    const [, m, d] = to.split("-");
    out.push({ label: `${d}/${m}`, balance: round(balance) });
  }
  return out;
}

/** Entradas e saídas realizadas num intervalo [from, to] (transferências não contam). */
export function periodTotals(movements: FinanceMovement[], from: string, to: string): { income: number; expense: number; result: number } {
  let income = 0;
  let expense = 0;
  for (const m of movements) {
    if (!isRealizedPayment(m) || m.movedOn < from || m.movedOn > to) continue;
    if (m.entryKind === "income") income += Number(m.amount);
    else expense += Number(m.amount);
  }
  return { income: round(income), expense: round(expense), result: round(income - expense) };
}

/** Variação percentual (null quando a base é zero). */
export function variation(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

/* ---------- Resultado gerencial e fluxo de caixa ---------- */

/**
 * Base de apuração do resultado:
 * - "cash"    = regime de caixa: só o dinheiro que entrou ou saiu, pela data
 *   do pagamento/recebimento;
 * - "accrual" = regime de competência: tudo que não foi cancelado, pelo mês a
 *   que a receita/despesa pertence — quitados pelo valor pago, em aberto pelo
 *   valor previsto.
 */
export type ResultBasis = "cash" | "accrual";

export const BASIS_LABEL: Record<ResultBasis, string> = {
  cash: "Regime de caixa (quando o dinheiro mexeu)",
  accrual: "Regime de competência (mês a que pertence)",
};

/** Meses "AAAA-MM" de `from` até `to` (datas "AAAA-MM-DD"), no máximo 36. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let k = monthKey(from);
  const end = monthKey(to);
  while (k <= end && out.length < 36) {
    out.push(k);
    k = monthKey(addMonths(`${k}-01`, 1));
  }
  return out;
}

/** Meses "AAAA-MM" de janeiro a dezembro de um ano. */
export function yearMonths(year: number): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}

export type ResultRow = { name: string; values: number[]; total: number };
export type ResultStatement = {
  months: string[];
  income: ResultRow[];
  expense: ResultRow[];
  totalIncome: number[];
  totalExpense: number[];
  result: number[];
  /** Resultado ÷ receitas, em % com 1 casa (null quando não há receita). */
  margin: (number | null)[];
  sumIncome: number;
  sumExpense: number;
  sumResult: number;
  sumMargin: number | null;
};

/** Pontos (mês, tipo, categoria, valor) conforme o regime. */
function basisPoints(
  entries: FinanceEntry[],
  movements: FinanceMovement[],
  basis: ResultBasis,
): { month: string; kind: FinanceKind; category: string; value: number }[] {
  if (basis === "cash") {
    return movements
      .filter(isRealizedPayment)
      .map((m) => ({ month: monthKey(m.movedOn), kind: m.entryKind!, category: m.categoryName ?? "Sem categoria", value: Number(m.amount) }));
  }
  return entries
    .filter((e) => e.status !== "cancelled")
    .map((e) => ({
      month: monthKey(e.competenceDate || e.dueDate),
      kind: e.kind,
      category: e.categoryName,
      value: e.status === "settled" ? realizedValue(e) : Number(e.amount),
    }));
}

/**
 * Resultado gerencial (DRE simplificada) mês a mês, linhas por categoria.
 * `categoryOrder` (nomes) define a ordem; categorias sem valor no período não aparecem.
 */
export function resultStatement(
  entries: FinanceEntry[],
  movements: FinanceMovement[],
  months: string[],
  basis: ResultBasis,
  categoryOrder: string[] = [],
): ResultStatement {
  const idx = new Map(months.map((m, i) => [m, i]));
  const rows: Record<FinanceKind, Map<string, number[]>> = { income: new Map(), expense: new Map() };
  for (const p of basisPoints(entries, movements, basis)) {
    const i = idx.get(p.month);
    if (i === undefined) continue;
    const map = rows[p.kind];
    if (!map.has(p.category)) map.set(p.category, months.map(() => 0));
    map.get(p.category)![i] += p.value;
  }
  const order = (name: string) => {
    const i = categoryOrder.indexOf(name);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  const build = (map: Map<string, number[]>): ResultRow[] =>
    [...map.entries()]
      .map(([name, values]) => ({ name, values: values.map(round), total: round(values.reduce((s, v) => s + v, 0)) }))
      .sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name, "pt-BR"));
  const income = build(rows.income);
  const expense = build(rows.expense);
  const col = (list: ResultRow[]) => months.map((_, i) => round(list.reduce((s, r) => s + r.values[i], 0)));
  const totalIncome = col(income);
  const totalExpense = col(expense);
  const result = months.map((_, i) => round(totalIncome[i] - totalExpense[i]));
  const pct = (r: number, inc: number) => (inc ? Math.round((r / inc) * 1000) / 10 : null);
  const sumIncome = round(totalIncome.reduce((s, v) => s + v, 0));
  const sumExpense = round(totalExpense.reduce((s, v) => s + v, 0));
  const sumResult = round(sumIncome - sumExpense);
  return {
    months,
    income,
    expense,
    totalIncome,
    totalExpense,
    result,
    margin: months.map((_, i) => pct(result[i], totalIncome[i])),
    sumIncome,
    sumExpense,
    sumResult,
    sumMargin: pct(sumResult, sumIncome),
  };
}

export type CashFlowMonth = {
  key: string;
  label: string;
  opening: number;
  income: number;
  expense: number;
  /** Saldo inicial de contas abertas dentro do mês. */
  newAccounts: number;
  closing: number;
};

/**
 * Fluxo de caixa realizado mês a mês: saldo inicial, entradas, saídas,
 * saldo de abertura de contas novas e saldo final. Transferências entre
 * contas próprias se anulam no total.
 */
export function cashFlow(accounts: FinanceAccount[], movements: FinanceMovement[], months: string[]): CashFlowMonth[] {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return months.map((key) => {
    const first = `${key}-01`;
    const last = addDays(addMonths(first, 1), -1);
    const opening = balanceAt(accounts, movements, addDays(first, -1));
    const closing = balanceAt(accounts, movements, last);
    let income = 0;
    let expense = 0;
    for (const m of movements) {
      if (!isRealizedPayment(m) || m.movedOn < first || m.movedOn > last) continue;
      const a = byId.get(m.accountId);
      if (!a || m.movedOn < a.openingDate) continue;
      if (m.entryKind === "income") income += Number(m.amount);
      else expense += Number(m.amount);
    }
    income = round(income);
    expense = round(expense);
    return { key, label: monthLabel(key), opening, income, expense, newAccounts: round(closing - opening - income + expense), closing };
  });
}

/** Movimentações ativas de um intervalo, para listas e cliques nos gráficos. */
export function movementsIn(movements: FinanceMovement[], from: string, to: string): FinanceMovement[] {
  return movements.filter((m) => m.status === "active" && m.movedOn >= from && m.movedOn <= to);
}

export function round(n: number): number {
  return Math.round(n * 100) / 100;
}
