/**
 * Comissões da equipe (Etapa 4c) — funções puras usadas pelas telas e pelos
 * testes (lib/supabase/__tests__/commissions.test.ts). O cálculo do valor e
 * a escolha da regra são feitos no banco (calculate_commissions); aqui ficam
 * a situação exibida, os resumos e a prévia da regra.
 */

export type CommissionCalc = "percent" | "fixed";
export type CommissionStatus = "pending" | "approved" | "cancelled";
export type OperationTypeCode = "NEW_ADHESION" | "CONTEMPLATED_PURCHASE" | "TRANSFER_IN";
export type MemberRole = "admin" | "manager" | "advisor" | "operations" | "finance" | "compliance" | "viewer";

export type CommissionRule = {
  id: string;
  name: string;
  memberUserId: string | null;
  memberRole: MemberRole | null;
  operationType: OperationTypeCode | null;
  calcType: CommissionCalc;
  percent: number | null;
  fixedAmount: number | null;
  validFrom: string;
  validUntil: string | null;
  isActive: boolean;
  notes: string | null;
};

export type Commission = {
  id: string;
  contractId: string;
  contractLabel: string;
  clientName: string;
  memberUserId: string;
  memberName: string;
  ruleId: string;
  ruleName: string;
  referenceDate: string;
  baseAmount: number;
  calcType: CommissionCalc;
  percent: number | null;
  amount: number;
  status: CommissionStatus;
  financeEntryId: string | null;
  entryStatus: "planned" | "settled" | "cancelled" | null;
  entryDueDate: string | null;
  entrySettledOn: string | null;
  cancelReason: string | null;
};

/** Situação mostrada na tela, juntando a comissão e o lançamento do Financeiro. */
export type CommissionView = "pending" | "approved" | "paid" | "reversed" | "cancelled";

export const VIEW_LABEL: Record<CommissionView, string> = {
  pending: "A aprovar",
  approved: "Aprovada — a pagar",
  paid: "Paga",
  reversed: "Pagamento estornado",
  cancelled: "Cancelada",
};

export const ROLE_LABEL: Record<MemberRole, string> = {
  admin: "Administrador",
  manager: "Gestor",
  advisor: "Assessor",
  operations: "Operações",
  finance: "Financeiro",
  compliance: "Conformidade",
  viewer: "Visualizador",
};

export const OPERATION_LABEL: Record<OperationTypeCode, string> = {
  NEW_ADHESION: "Nova cota (adesão)",
  CONTEMPLATED_PURCHASE: "Cota contemplada",
  TRANSFER_IN: "Transferência recebida",
};

export function commissionView(c: Pick<Commission, "status" | "entryStatus">): CommissionView {
  if (c.status === "cancelled") return "cancelled";
  if (c.status === "pending") return "pending";
  if (c.entryStatus === "settled") return "paid";
  if (c.entryStatus === "cancelled") return "reversed";
  return "approved";
}

export function ruleTargetLabel(rule: Pick<CommissionRule, "memberUserId" | "memberRole">, names: Record<string, string>): string {
  if (rule.memberUserId) return names[rule.memberUserId] ?? "Pessoa da equipe";
  if (rule.memberRole) return `Perfil ${ROLE_LABEL[rule.memberRole]}`;
  return "Toda a equipe";
}

export function ruleValueLabel(rule: Pick<CommissionRule, "calcType" | "percent" | "fixedAmount">): string {
  if (rule.calcType === "percent") return `${(rule.percent ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}% do crédito`;
  return `${(rule.fixedAmount ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por operação`;
}

/** Mesma conta do banco: percentual arredondado em centavos, ou o valor fixo. */
export function previewAmount(rule: Pick<CommissionRule, "calcType" | "percent" | "fixedAmount">, credit: number): number {
  if (rule.calcType === "fixed") return rule.fixedAmount ?? 0;
  return Math.round(credit * (rule.percent ?? 0)) / 100;
}

export type MemberSummary = { memberUserId: string; memberName: string; pending: number; approved: number; paid: number; count: number };

/** Totais por pessoa (canceladas e estornadas fora), maior total primeiro. */
export function summaryByMember(list: Commission[]): MemberSummary[] {
  const map = new Map<string, MemberSummary>();
  for (const c of list) {
    const v = commissionView(c);
    if (v === "cancelled" || v === "reversed") continue;
    const s = map.get(c.memberUserId) ?? { memberUserId: c.memberUserId, memberName: c.memberName, pending: 0, approved: 0, paid: 0, count: 0 };
    s[v] += c.amount;
    s.count += 1;
    map.set(c.memberUserId, s);
  }
  return [...map.values()]
    .map((s) => ({ ...s, pending: r2(s.pending), approved: r2(s.approved), paid: r2(s.paid) }))
    .sort((a, b) => b.pending + b.approved + b.paid - (a.pending + a.approved + a.paid));
}

export function totalsByView(list: Commission[]): Record<CommissionView, number> {
  const t: Record<CommissionView, number> = { pending: 0, approved: 0, paid: 0, reversed: 0, cancelled: 0 };
  for (const c of list) t[commissionView(c)] += c.amount;
  (Object.keys(t) as CommissionView[]).forEach((k) => (t[k] = r2(t[k])));
  return t;
}

/** Série mensal pela data da operação: a aprovar, a pagar e pagas. */
export function monthlyCommissions(list: Commission[], months: string[]): { key: string; pending: number; approved: number; paid: number }[] {
  const map = new Map(months.map((k) => [k, { key: k, pending: 0, approved: 0, paid: 0 }]));
  for (const c of list) {
    const v = commissionView(c);
    if (v === "cancelled" || v === "reversed") continue;
    const p = map.get(c.referenceDate.slice(0, 7));
    if (p) p[v] += c.amount;
  }
  return months.map((k) => {
    const p = map.get(k)!;
    return { key: k, pending: r2(p.pending), approved: r2(p.approved), paid: r2(p.paid) };
  });
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}
