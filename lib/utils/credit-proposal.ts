/**
 * Simulação e proposta de carta de crédito (Etapa 5a) — funções puras.
 * A MESMA conta é feita no banco (credit_proposals_guard), que é quem grava:
 *   parcela = crédito × (1 + taxa de administração% + fundo de reserva%) ÷ prazo + seguro mensal
 * São estimativas: valem os números da administradora.
 */

export type ProposalStatus = "draft" | "sent" | "accepted" | "rejected" | "cancelled";

export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  draft: "Rascunho",
  sent: "Enviada",
  accepted: "Aceita",
  rejected: "Recusada",
  cancelled: "Cancelada",
};

export type SimulationInput = {
  creditAmount: number;
  termMonths: number;
  adminFeePct: number;
  reserveFundPct: number;
  insuranceMonthly: number;
};

export type SimulationResult = {
  commonFundMonthly: number;
  adminFeeMonthly: number;
  reserveFundMonthly: number;
  insuranceMonthly: number;
  installment: number;
  total: number;
  /** Quanto se paga além do crédito (taxas + fundo + seguro). */
  extraCost: number;
  /** extraCost ÷ crédito, em %, 1 casa. */
  extraCostPct: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function simulationProblems(i: SimulationInput): string[] {
  const out: string[] = [];
  if (!(i.creditAmount > 0)) out.push("Informe o valor do crédito.");
  if (!Number.isInteger(i.termMonths) || i.termMonths < 1 || i.termMonths > 400) out.push("Prazo entre 1 e 400 meses.");
  if (!(i.adminFeePct >= 0 && i.adminFeePct <= 100)) out.push("Taxa de administração entre 0% e 100%.");
  if (!(i.reserveFundPct >= 0 && i.reserveFundPct <= 100)) out.push("Fundo de reserva entre 0% e 100%.");
  if (!(i.insuranceMonthly >= 0)) out.push("Seguro mensal não pode ser negativo.");
  return out;
}

export function simulate(i: SimulationInput): SimulationResult {
  const commonFundMonthly = i.creditAmount / i.termMonths;
  const adminFeeMonthly = (i.creditAmount * i.adminFeePct) / 100 / i.termMonths;
  const reserveFundMonthly = (i.creditAmount * i.reserveFundPct) / 100 / i.termMonths;
  // Igual ao banco: arredonda a parcela uma vez, e o total é parcela × prazo.
  const installment = r2((i.creditAmount * (1 + i.adminFeePct / 100 + i.reserveFundPct / 100)) / i.termMonths + i.insuranceMonthly);
  const total = r2(installment * i.termMonths);
  const extraCost = r2(total - i.creditAmount);
  return {
    commonFundMonthly: r2(commonFundMonthly),
    adminFeeMonthly: r2(adminFeeMonthly),
    reserveFundMonthly: r2(reserveFundMonthly),
    insuranceMonthly: r2(i.insuranceMonthly),
    installment,
    total,
    extraCost,
    extraCostPct: Math.round((extraCost / i.creditAmount) * 1000) / 10,
  };
}

/** Próximas situações permitidas (o banco confere de novo). */
export function nextStatuses(s: ProposalStatus): ProposalStatus[] {
  if (s === "draft") return ["sent", "cancelled"];
  if (s === "sent") return ["accepted", "rejected", "cancelled"];
  return [];
}
