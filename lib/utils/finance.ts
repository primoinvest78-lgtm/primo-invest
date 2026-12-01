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
  /** Criada por "Carregar exemplos" (some com "Remover exemplos"). */
  isSample?: boolean;
};

export type FinanceCategory = {
  id: string;
  kind: FinanceKind;
  name: string;
  isActive: boolean;
  suggested: boolean;
  defaultNature: FinanceNature | null;
  /** Orçamento mensal (só despesas; null = sem orçamento). */
  monthlyBudget?: number | null;
};

export type FinanceCostCenter = {
  id: string;
  name: string;
  isActive: boolean;
  suggested: boolean;
  /** Orçamento mensal da área (null = sem orçamento). */
  monthlyBudget?: number | null;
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
  /** Criado por "Carregar exemplos". */
  isSample?: boolean;
  /** Quem lançou (responsável pelo lançamento). */
  createdByName?: string | null;
  /** De onde veio: "operacao" = receita gerada de uma operação de carta. */
  origin?: "operacao" | null;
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

/* ---------- Filtro "Situação" das listas (também usado nos links ?situacao=) ---------- */

export type Situation = "open" | "overdue" | "today" | "7d" | "30d" | "partial" | "settled" | "cancelled" | "all";

export const SITUATION_LABEL: Record<Situation, string> = {
  open: "Em aberto",
  overdue: "Vencidos/atrasados",
  today: "Vencem hoje",
  "7d": "Vencem em 7 dias",
  "30d": "Vencem em 30 dias",
  partial: "Parcialmente pagos",
  settled: "Quitados",
  cancelled: "Cancelados",
  all: "Todos",
};

export function isSituation(v: string | undefined | null): v is Situation {
  return Boolean(v && v in SITUATION_LABEL);
}

/** "Vencem em 7/30 dias" inclui hoje e não inclui os já vencidos. */
export function matchesSituation(e: Pick<FinanceEntry, "status" | "dueDate" | "paidAmount">, s: Situation, today: string): boolean {
  switch (s) {
    case "open":
      return e.status === "planned";
    case "overdue":
      return e.status === "planned" && e.dueDate < today;
    case "today":
      return e.status === "planned" && e.dueDate === today;
    case "7d":
      return e.status === "planned" && e.dueDate >= today && e.dueDate <= addDays(today, 7);
    case "30d":
      return e.status === "planned" && e.dueDate >= today && e.dueDate <= addDays(today, 30);
    case "partial":
      return e.status === "planned" && (Number(e.paidAmount) || 0) > 0;
    case "settled":
      return e.status === "settled";
    case "cancelled":
      return e.status === "cancelled";
    default:
      return true;
  }
}

/* ---------- Fluxo de caixa cronológico (Data · Descrição · Entrada · Saída · Saldo) ---------- */

export type FlowMode = "realized" | "planned" | "combined";

export const FLOW_MODE_LABEL: Record<FlowMode, string> = {
  realized: "Realizado",
  planned: "Previsto",
  combined: "Realizado + previsto",
};

export type FlowRow = {
  key: string;
  date: string;
  description: string;
  detail: string;
  inflow: number;
  outflow: number;
  balance: number;
  /** "realized" = dinheiro que já mexeu; "planned" = o que falta de um lançamento em aberto. */
  nature: "opening" | "realized" | "planned" | "transfer";
  entryId: string | null;
  overdue: boolean;
};

/**
 * Linhas do fluxo de caixa em ordem de data, com saldo acumulado.
 * - Realizado: saldo no dia anterior a `from` + movimentações ativas no período
 *   (transferências só aparecem quando se olha uma conta; no total elas se anulam).
 * - Previsto: parte do saldo de hoje e soma o que falta dos lançamentos em aberto
 *   (os vencidos entram na data de hoje).
 * - Combinado: realizado até hoje e previsto depois.
 */
export function cashFlowRows(input: {
  accounts: FinanceAccount[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  from: string;
  to: string;
  today: string;
  mode: FlowMode;
  /** Uma conta só (null = todas as contas). */
  accountId: string | null;
  /** Só uma categoria (pelo nome; null = todas). */
  category: string | null;
}): { opening: number; rows: FlowRow[]; closing: number; inflow: number; outflow: number } {
  const { entries, movements, from, to, today, mode, accountId, category } = input;
  const accounts = input.accounts.filter((a) => (accountId ? a.id === accountId : true));
  const accIds = new Set(accounts.map((a) => a.id));
  const rows: Omit<FlowRow, "balance">[] = [];

  const realizedFrom = from;
  const realizedTo = mode === "realized" ? to : mode === "combined" ? (to < today ? to : today) : addDays(from, -1);
  const plannedOn = mode !== "realized";

  // Saldo de partida
  let opening: number;
  if (mode === "planned") {
    opening = round(accounts.filter((a) => a.openingDate <= today).reduce((s, a) => s + accountBalance(a, movements, today), 0));
  } else {
    opening = balanceAt(accounts, movements, addDays(from, -1));
    // Contas abertas dentro do período entram como uma linha de saldo inicial.
    for (const a of accounts) {
      if (a.openingDate >= from && a.openingDate <= realizedTo && Number(a.openingBalance) !== 0 && !category) {
        const v = Number(a.openingBalance);
        rows.push({
          key: `open-${a.id}`,
          date: a.openingDate,
          description: `Saldo inicial — ${a.name}`,
          detail: "Abertura da conta",
          inflow: v > 0 ? v : 0,
          outflow: v < 0 ? -v : 0,
          nature: "opening",
          entryId: null,
          overdue: false,
        });
      }
    }
  }

  if (mode !== "planned") {
    for (const m of movements) {
      if (m.status !== "active" || !accIds.has(m.accountId)) continue;
      if (m.movedOn < realizedFrom || m.movedOn > realizedTo) continue;
      const acc = accounts.find((a) => a.id === m.accountId);
      if (acc && m.movedOn < acc.openingDate) continue;
      if (m.kind === "transfer" && !accountId) continue;
      if (category && m.categoryName !== category) continue;
      rows.push({
        key: m.id,
        date: m.movedOn,
        description: m.kind === "transfer" ? `Transferência ${m.direction === "in" ? "recebida" : "enviada"}` : m.description,
        detail: m.kind === "transfer" ? m.accountName : `${m.categoryName ?? ""} · ${m.accountName}`,
        inflow: m.direction === "in" ? Number(m.amount) : 0,
        outflow: m.direction === "out" ? Number(m.amount) : 0,
        nature: m.kind === "transfer" ? "transfer" : "realized",
        entryId: m.entryId,
        overdue: false,
      });
    }
  }

  if (plannedOn) {
    const start = mode === "planned" ? (from > today ? from : today) : addDays(today, 1);
    for (const e of entries) {
      const left = remaining(e);
      if (!left) continue;
      if (accountId && e.accountId !== accountId) continue;
      if (category && e.categoryName !== category) continue;
      const overdue = e.dueDate < today;
      // Vencidos e os de hoje entram na data de hoje; o resto, no vencimento.
      const date = e.dueDate <= today ? (mode === "planned" ? today : addDays(today, 1)) : e.dueDate;
      if (date < start || date > to) continue;
      rows.push({
        key: `plan-${e.id}`,
        date,
        description: e.description,
        detail: `${e.categoryName}${overdue ? ` · venceu em ${e.dueDate.split("-").reverse().join("/")}` : ""}${e.paidAmount > 0 ? " · parcial" : ""}`,
        inflow: e.kind === "income" ? left : 0,
        outflow: e.kind === "expense" ? left : 0,
        nature: "planned",
        entryId: e.id,
        overdue,
      });
    }
  }

  const order = { opening: 0, transfer: 1, realized: 1, planned: 2 } as const;
  rows.sort((a, b) => a.date.localeCompare(b.date) || order[a.nature] - order[b.nature] || a.description.localeCompare(b.description, "pt-BR"));
  // Com uma categoria escolhida, o "saldo" é só o acumulado daquela categoria.
  if (category) opening = 0;
  let balance = opening;
  let inflow = 0;
  let outflow = 0;
  const out: FlowRow[] = rows.map((r) => {
    balance = round(balance + r.inflow - r.outflow);
    inflow += r.inflow;
    outflow += r.outflow;
    return { ...r, balance };
  });
  return { opening, rows: out, closing: round(balance), inflow: round(inflow), outflow: round(outflow) };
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

export type NaturePoint = { key: string; label: string; fixed: number; variable: number; extraordinary: number; asset: number; none: number };

/** Despesa realizada por mês e por tipo (fixa, variável, extraordinária, compra de bens, sem tipo). */
export function natureSeries(movements: FinanceMovement[], months: string[]): NaturePoint[] {
  const map = new Map(months.map((k) => [k, { key: k, label: monthLabel(k), fixed: 0, variable: 0, extraordinary: 0, asset: 0, none: 0 }]));
  for (const m of movements) {
    if (!isRealizedPayment(m) || m.entryKind !== "expense") continue;
    const p = map.get(monthKey(m.movedOn));
    if (!p) continue;
    p[m.nature ?? "none"] += Number(m.amount);
  }
  return months.map((k) => {
    const p = map.get(k)!;
    return { ...p, fixed: round(p.fixed), variable: round(p.variable), extraordinary: round(p.extraordinary), asset: round(p.asset), none: round(p.none) };
  });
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

/* ---------- Fechamento do mês (Etapa A1) ---------- */

export type ClosingItem = {
  key: string;
  label: string;
  hint: string;
  count: number;
  amount: number | null;
  /** "atencao" conta como pendência; "info" só informa. */
  severity: "atencao" | "info";
  href: string;
};

function monthRange(month: string): { first: string; last: string } {
  const first = `${month}-01`;
  return { first, last: addDays(addMonths(first, 1), -1) };
}

/**
 * Pendências contábeis de um mês ("AAAA-MM"): o que conferir antes de
 * fechar. Cada item leva à lista já filtrada (?mes=…).
 */
export function closingChecklist(input: {
  accounts: FinanceAccount[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  month: string;
  today: string;
}): ClosingItem[] {
  const { accounts, entries, movements, month, today } = input;
  const { first, last } = monthRange(month);
  const inComp = (e: FinanceEntry) => e.status !== "cancelled" && monthKey(e.competenceDate || e.dueDate) === month;
  const paysInMonth = movements.filter((m) => isRealizedPayment(m) && m.movedOn >= first && m.movedOn <= last);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const q = `mes=${month}`;
  const sum = (list: number[]) => round(list.reduce((a, b) => a + b, 0));
  const items: ClosingItem[] = [];

  const paidEntries = [...new Set(paysInMonth.map((m) => m.entryId!))].map((id) => byId.get(id)).filter((e): e is FinanceEntry => Boolean(e));
  const noReceipt = paidEntries.filter((e) => !e.documentId);
  items.push({
    key: "comprovante",
    label: "Pagamentos e recebimentos sem comprovante",
    hint: "Anexe o comprovante em cada lançamento (botão Comprovante).",
    count: noReceipt.length,
    amount: sum(paysInMonth.filter((m) => noReceipt.some((e) => e.id === m.entryId)).map((m) => m.amount)),
    severity: "atencao",
    href: `/financeiro/lancamentos?situacao=all&comprovante=sem&${q}`,
  });

  const expenses = entries.filter((e) => inComp(e) && e.kind === "expense");
  const noNature = expenses.filter((e) => !e.nature);
  items.push({
    key: "sem-tipo",
    label: "Despesas sem tipo (fixa, variável…)",
    hint: "Sem o tipo, a despesa não entra em custos fixos nem variáveis.",
    count: noNature.length,
    amount: sum(noNature.map((e) => e.amount)),
    severity: "atencao",
    href: `/financeiro/despesas?situacao=all&natureza=sem&${q}`,
  });
  const noArea = expenses.filter((e) => e.allocations.length === 0);
  items.push({
    key: "sem-area",
    label: "Despesas sem área (centro de custo)",
    hint: "Sem a área, não dá para saber qual parte da empresa gastou.",
    count: noArea.length,
    amount: sum(noArea.map((e) => e.amount)),
    severity: "atencao",
    href: `/financeiro/despesas?situacao=all&area=sem&${q}`,
  });

  const open = entries.filter((e) => inComp(e) && e.status === "planned");
  const monthEnded = last < today;
  items.push({
    key: "em-aberto",
    label: "Lançamentos do mês ainda em aberto",
    hint: monthEnded ? "O mês acabou e eles não foram pagos nem recebidos. Confira se foram pagos e não registrados." : "O mês ainda não acabou.",
    count: open.length,
    amount: sum(open.map((e) => remaining(e))),
    severity: monthEnded ? "atencao" : "info",
    href: `/financeiro/lancamentos?situacao=open&${q}`,
  });
  const partial = open.filter((e) => e.paidAmount > 0);
  items.push({
    key: "parciais",
    label: "Pagos ou recebidos só em parte",
    hint: "Ainda falta uma parte; confira se o restante tem previsão.",
    count: partial.length,
    amount: sum(partial.map((e) => remaining(e))),
    severity: "info",
    href: `/financeiro/lancamentos?situacao=partial&${q}`,
  });

  const otherComp = paysInMonth.filter((m) => {
    const e = byId.get(m.entryId!);
    return e && monthKey(e.competenceDate || e.dueDate) !== month;
  });
  items.push({
    key: "competencia",
    label: "Pagos neste mês, mas de outra competência",
    hint: "Normal (ex.: aluguel de outubro pago em novembro). No regime de competência eles contam no mês a que pertencem.",
    count: otherComp.length,
    amount: sum(otherComp.map((m) => m.amount)),
    severity: "info",
    href: `/financeiro/lancamentos?situacao=all&${q}`,
  });

  const negative = accounts.filter((a) => a.openingDate <= last && accountBalance(a, movements, last) < 0);
  items.push({
    key: "saldo-negativo",
    label: "Contas com saldo negativo no fim do mês",
    hint: "Confira se falta registrar alguma entrada ou se a data de algum pagamento está errada.",
    count: negative.length,
    amount: negative.length ? sum(negative.map((a) => accountBalance(a, movements, last))) : null,
    severity: "atencao",
    href: "/financeiro/contas",
  });

  const samples = entries.filter((e) => e.isSample && (monthKey(e.competenceDate || e.dueDate) === month || paysInMonth.some((m) => m.entryId === e.id)));
  items.push({
    key: "exemplos",
    label: "Dados de exemplo no mês",
    hint: "Remova os exemplos (Visão geral → Remover exemplos) antes de fechar um mês real.",
    count: samples.length,
    amount: null,
    severity: "atencao",
    href: "/financeiro",
  });
  return items;
}

export function pendingCount(items: ClosingItem[]): number {
  return items.filter((i) => i.severity === "atencao").reduce((s, i) => s + i.count, 0);
}

export type MonthSnapshot = {
  month: string;
  receitasCaixa: number;
  despesasCaixa: number;
  resultadoCaixa: number;
  receitasCompetencia: number;
  despesasCompetencia: number;
  resultadoCompetencia: number;
  custosFixos: number;
  custosVariaveis: number;
  saldoFinal: number;
  aPagarEmAberto: number;
  aReceberEmAberto: number;
};

/** Retrato dos números de um mês (o mesmo que fica guardado ao fechar). */
export function monthSnapshot(input: { accounts: FinanceAccount[]; entries: FinanceEntry[]; movements: FinanceMovement[]; month: string }): MonthSnapshot {
  const { accounts, entries, movements, month } = input;
  const { first, last } = monthRange(month);
  const cash = periodTotals(movements, first, last);
  const accr = resultStatement(entries, movements, [month], "accrual");
  const nat = byNature(movements.filter((m) => m.movedOn >= first && m.movedOn <= last));
  const openComp = entries.filter((e) => e.status === "planned" && monthKey(e.competenceDate || e.dueDate) === month);
  return {
    month,
    receitasCaixa: cash.income,
    despesasCaixa: cash.expense,
    resultadoCaixa: cash.result,
    receitasCompetencia: accr.sumIncome,
    despesasCompetencia: accr.sumExpense,
    resultadoCompetencia: accr.sumResult,
    custosFixos: nat.find((n) => n.nature === "fixed")?.total ?? 0,
    custosVariaveis: nat.find((n) => n.nature === "variable")?.total ?? 0,
    saldoFinal: balanceAt(accounts, movements, last),
    aPagarEmAberto: round(openComp.filter((e) => e.kind === "expense").reduce((s, e) => s + remaining(e), 0)),
    aReceberEmAberto: round(openComp.filter((e) => e.kind === "income").reduce((s, e) => s + remaining(e), 0)),
  };
}

/** Filtro "?mes=AAAA-MM" das listas: competência no mês OU dinheiro mexido no mês. */
export function touchesMonth(e: FinanceEntry, movements: FinanceMovement[], month: string): boolean {
  if (monthKey(e.competenceDate || e.dueDate) === month) return true;
  return movements.some((m) => m.entryId === e.id && m.status === "active" && monthKey(m.movedOn) === month);
}

/**
 * Despesa PAGA por área da empresa (centro de custo). Cada pagamento é
 * dividido pelos percentuais do lançamento (centavos fecham com o total);
 * sem divisão vai para "Sem área". Filtre as movimentações pelo período antes.
 */
export function byCostCenter(
  entries: FinanceEntry[],
  movements: FinanceMovement[],
  centers: { id: string; name: string }[],
): { costCenterId: string | null; name: string; total: number; share: number }[] {
  const entryById = new Map(entries.map((e) => [e.id, e]));
  const nameById = new Map(centers.map((c) => [c.id, c.name]));
  const totals = new Map<string | null, number>();
  for (const m of movements) {
    if (!isRealizedPayment(m) || m.entryKind !== "expense") continue;
    const e = m.entryId ? entryById.get(m.entryId) : undefined;
    const parts = e && e.allocations.length ? allocationAmounts(m.amount, e.allocations) : [{ costCenterId: null as string | null, amount: m.amount }];
    for (const p of parts) totals.set(p.costCenterId, (totals.get(p.costCenterId) ?? 0) + p.amount);
  }
  const sum = [...totals.values()].reduce((a, b) => a + b, 0);
  return [...totals.entries()]
    .map(([id, total]) => ({
      costCenterId: id,
      name: id ? nameById.get(id) ?? "Área removida" : "Sem área",
      total: round(total),
      share: sum ? Math.round((total / sum) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

/* ---------- Repetição de lançamentos (5.3) ---------- */

export type RepeatEvery = "week" | "month" | "quarter" | "semester" | "year" | "custom";

export const REPEAT_LABEL: Record<RepeatEvery, string> = {
  week: "Toda semana",
  month: "Todo mês",
  quarter: "A cada 3 meses (trimestral)",
  semester: "A cada 6 meses (semestral)",
  year: "Todo ano",
  custom: "Personalizada (a cada N meses)",
};

/** Data da repetição número i (0 = a primeira), mantendo o dia do mês. */
export function repeatDate(date: string, every: RepeatEvery, i: number, intervalMonths = 1): string {
  switch (every) {
    case "custom":
      return addMonths(date, Math.max(1, Math.trunc(intervalMonths)) * i);
    case "week":
      return addDays(date, 7 * i);
    case "quarter":
      return addMonths(date, 3 * i);
    case "semester":
      return addMonths(date, 6 * i);
    case "year":
      return addMonths(date, 12 * i);
    default:
      return addMonths(date, i);
  }
}

/* ---------- Orçamento mensal por categoria (item 9) ---------- */

export type BudgetRow = {
  categoryId: string;
  name: string;
  /** Orçado no período (orçamento mensal × meses do período). */
  budget: number;
  spent: number;
  /** Orçado − realizado (negativo = estourou). */
  difference: number;
  /** % do orçamento usado (1 casa). */
  usedPct: number;
  /** Projeção até o fim do mês (só quando o período é o mês atual). */
  projected: number | null;
  status: "ok" | "atencao" | "estourou";
};

/**
 * Orçado × realizado por categoria de despesa com orçamento definido.
 * Realizado = despesas PAGAS no período (regime de caixa).
 * Atenção a partir de 80%; estourou acima de 100%.
 */
export function budgetStatus(input: {
  categories: { id: string; name: string; kind: FinanceKind; monthlyBudget?: number | null }[];
  movements: FinanceMovement[];
  from: string;
  to: string;
  today: string;
}): BudgetRow[] {
  const { categories, movements, from, to, today } = input;
  const months = Math.max(monthsBetween(from, to).length, 1);
  const inPeriod = movements.filter((m) => isRealizedPayment(m) && m.entryKind === "expense" && m.movedOn >= from && m.movedOn <= to);
  const currentMonthOnly = monthKey(from) === monthKey(today) && monthKey(to) === monthKey(today);
  const dayOfMonth = Number(today.slice(8, 10));
  const daysInMonth = Number(addDays(addMonths(`${monthKey(today)}-01`, 1), -1).slice(8, 10));
  return categories
    .filter((c) => c.kind === "expense" && (c.monthlyBudget ?? 0) > 0)
    .map((c) => {
      const budget = round(Number(c.monthlyBudget) * months);
      const spent = round(inPeriod.filter((m) => m.categoryId === c.id).reduce((s, m) => s + m.amount, 0));
      const usedPct = budget ? Math.round((spent / budget) * 1000) / 10 : 0;
      const projected = currentMonthOnly ? round((spent / Math.max(dayOfMonth, 1)) * daysInMonth) : null;
      const status: BudgetRow["status"] = usedPct > 100 ? "estourou" : usedPct >= 80 ? "atencao" : "ok";
      return { categoryId: c.id, name: c.name, budget, spent, difference: round(budget - spent), usedPct, projected, status };
    })
    .sort((a, b) => b.usedPct - a.usedPct);
}

/* ---------- Resumo gerencial (item 15) ---------- */

/**
 * Frases curtas a partir dos números — só quando há dados suficientes.
 * Nada é inventado: cada frase sai de uma conta das telas. Previsões são
 * marcadas como previsão.
 */
export function managementSummary(input: {
  movements: FinanceMovement[];
  entries: FinanceEntry[];
  accounts: FinanceAccount[];
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  today: string;
  budgets?: BudgetRow[];
}): string[] {
  const { movements, entries, accounts, from, to, prevFrom, prevTo, today } = input;
  const out: string[] = [];
  const cur = periodTotals(movements, from, to);
  const prev = periodTotals(movements, prevFrom, prevTo);
  const fmt = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  if (cur.expense > 0 && prev.expense > 0) {
    const v = variation(cur.expense, prev.expense)!;
    const curCats = byCategory(movementsIn(movements, from, to), "expense");
    const prevCats = new Map(byCategory(movementsIn(movements, prevFrom, prevTo), "expense").map((c) => [c.name, c.total]));
    const growth = curCats
      .map((c) => ({ name: c.name, diff: round(c.total - (prevCats.get(c.name) ?? 0)) }))
      .sort((a, b) => b.diff - a.diff)[0];
    const dir = v > 0 ? `aumentaram ${Math.abs(v).toLocaleString("pt-BR")}%` : v < 0 ? `caíram ${Math.abs(v).toLocaleString("pt-BR")}%` : "ficaram iguais";
    out.push(
      `As despesas pagas ${dir} em relação ao período anterior.${growth && growth.diff > 0 && v > 0 ? ` O maior aumento foi em ${growth.name} (+${fmt(growth.diff)}).` : ""}`,
    );
  }
  if (cur.income > 0 || cur.expense > 0) {
    out.push(cur.result >= 0 ? `O período fechou com superávit de ${fmt(cur.result)} (recebido − pago).` : `O período está com déficit de ${fmt(-cur.result)} (recebido − pago).`);
  }
  const overduePay = entries.filter((e) => e.kind === "expense" && isOverdue(e, today));
  if (overduePay.length) {
    const n = overduePay.length;
    out.push(`${n === 1 ? "Há 1 conta a pagar vencida" : `Há ${n} contas a pagar vencidas`}, somando ${fmt(overduePay.reduce((s, e) => s + remaining(e), 0))}.`);
  }
  const over = (input.budgets ?? []).filter((b) => b.status === "estourou");
  if (over.length) out.push(`Orçamento estourado em: ${over.map((b) => b.name).join(", ")}.`);
  if (accounts.length) {
    const proj = projection(accounts, entries, movements, today, 5).slice(1);
    const firstWeek = proj[0];
    const min = proj.reduce<{ label: string; balance: number } | null>((m, p) => (!m || p.balance < m.balance ? p : m), null);
    if (min && min.balance < 0) {
      out.push(`Previsão: pelas contas em aberto, o saldo fica negativo (${fmt(min.balance)}) na semana de ${min.label}.`);
    } else if (firstWeek) {
      const bal = totalBalance(accounts, movements, today);
      const drop = round(bal - firstWeek.balance);
      if (bal > 0 && drop > bal * 0.2) out.push(`Previsão: a próxima semana concentra pagamentos — o saldo deve cair cerca de ${fmt(drop)}.`);
    }
  }
  return out;
}

/**
 * Orçamento por ÁREA (centro de custo): orçado (orçamento mensal × meses do
 * período) × despesas pagas na área (pela divisão de cada lançamento).
 */
export function areaBudgetStatus(input: {
  costCenters: FinanceCostCenter[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  from: string;
  to: string;
  today: string;
}): BudgetRow[] {
  const { costCenters, entries, movements, from, to, today } = input;
  const months = Math.max(monthsBetween(from, to).length, 1);
  const spentBy = new Map(byCostCenter(entries, movements.filter((m) => m.movedOn >= from && m.movedOn <= to), costCenters).map((a) => [a.costCenterId, a.total]));
  const currentMonthOnly = monthKey(from) === monthKey(today) && monthKey(to) === monthKey(today);
  const dayOfMonth = Number(today.slice(8, 10));
  const daysInMonth = Number(addDays(addMonths(`${monthKey(today)}-01`, 1), -1).slice(8, 10));
  return costCenters
    .filter((c) => (c.monthlyBudget ?? 0) > 0)
    .map((c) => {
      const budget = round(Number(c.monthlyBudget) * months);
      const spent = round(spentBy.get(c.id) ?? 0);
      const usedPct = budget ? Math.round((spent / budget) * 1000) / 10 : 0;
      const status: BudgetRow["status"] = usedPct > 100 ? "estourou" : usedPct >= 80 ? "atencao" : "ok";
      return { categoryId: c.id, name: c.name, budget, spent, difference: round(budget - spent), usedPct, projected: currentMonthOnly ? round((spent / Math.max(dayOfMonth, 1)) * daysInMonth) : null, status };
    })
    .sort((a, b) => b.usedPct - a.usedPct);
}

/** Despesa paga por área, mês a mês (para a evolução por área). */
export function costCenterSeries(entries: FinanceEntry[], movements: FinanceMovement[], centers: { id: string; name: string }[], months: string[]): { name: string; values: number[]; total: number }[] {
  const rows = new Map<string, number[]>();
  months.forEach((m, i) => {
    const first = `${m}-01`;
    const last = addDays(addMonths(first, 1), -1);
    for (const a of byCostCenter(entries, movements.filter((x) => x.movedOn >= first && x.movedOn <= last), centers)) {
      if (!rows.has(a.name)) rows.set(a.name, months.map(() => 0));
      rows.get(a.name)![i] = a.total;
    }
  });
  return [...rows.entries()].map(([name, values]) => ({ name, values, total: round(values.reduce((s, v) => s + v, 0)) })).sort((a, b) => b.total - a.total);
}
