/**
 * Resumo das parcelas mostrado ao cliente na Área do Cliente — função pura,
 * testada em lib/supabase/__tests__/client-portal.test.ts.
 */

export type PortalInstallment = {
  installmentNumber: number;
  dueDate: string | null;
  amount: number;
  paidAmount: number | null;
  paidAt: string | null;
  status: string;
};

const CLOSED = new Set(["paid", "exempt", "cancelled", "amortized"]);

/** "today" no formato AAAA-MM-DD (fuso de Brasília). */
export function isInstallmentOverdue(i: PortalInstallment, today: string): boolean {
  if (CLOSED.has(i.status)) return false;
  if (i.status === "overdue") return true;
  return Boolean(i.dueDate && i.dueDate < today);
}

export function installmentSummary(items: PortalInstallment[], today: string) {
  const paid = items.filter((i) => i.status === "paid");
  const overdue = items.filter((i) => isInstallmentOverdue(i, today));
  const next = items
    .filter((i) => !CLOSED.has(i.status) && !isInstallmentOverdue(i, today) && i.dueDate)
    .sort((a, b) => (a.dueDate as string).localeCompare(b.dueDate as string))[0] ?? null;
  return {
    total: items.length,
    paid: paid.length,
    paidAmount: paid.reduce((s, i) => s + (i.paidAmount ?? i.amount), 0),
    overdue: overdue.length,
    overdueAmount: overdue.reduce((s, i) => s + i.amount, 0),
    next,
  };
}

export const PORTAL_INSTALLMENT_LABEL: Record<string, string> = {
  paid: "Paga",
  pending: "Em aberto",
  overdue: "Em atraso",
  negotiated: "Negociada",
  exempt: "Isenta",
  cancelled: "Cancelada",
  amortized: "Amortizada",
};
