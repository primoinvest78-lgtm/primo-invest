import { createClient } from "@/lib/supabase/server";
import type { ProposalStatus } from "@/lib/utils/credit-proposal";

/** Propostas de carta de crédito de uma oportunidade (Etapa 5a). */
export type CreditProposal = {
  id: string;
  number: string;
  opportunityId: string;
  clientId: string | null;
  administratorId: string | null;
  consortiumType: string | null;
  creditAmount: number;
  termMonths: number;
  adminFeePct: number;
  reserveFundPct: number;
  insuranceMonthly: number;
  adjustmentIndex: string | null;
  installmentAmount: number;
  totalAmount: number;
  validUntil: string | null;
  notes: string | null;
  status: ProposalStatus;
  sentAt: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  contractId: string | null;
  createdAt: string;
};

type Raw = {
  id: string; number: string; opportunity_id: string; client_id: string | null; administrator_id: string | null;
  consortium_type: string | null; credit_amount: number | string; term_months: number; admin_fee_pct: number | string;
  reserve_fund_pct: number | string; insurance_monthly: number | string; adjustment_index: string | null;
  installment_amount: number | string; total_amount: number | string; valid_until: string | null; notes: string | null;
  status: ProposalStatus; sent_at: string | null; decided_at: string | null; decision_reason: string | null;
  contract_id: string | null; created_at: string;
};

export function mapProposal(r: Raw): CreditProposal {
  return {
    id: r.id,
    number: r.number,
    opportunityId: r.opportunity_id,
    clientId: r.client_id,
    administratorId: r.administrator_id,
    consortiumType: r.consortium_type,
    creditAmount: Number(r.credit_amount),
    termMonths: r.term_months,
    adminFeePct: Number(r.admin_fee_pct),
    reserveFundPct: Number(r.reserve_fund_pct),
    insuranceMonthly: Number(r.insurance_monthly),
    adjustmentIndex: r.adjustment_index,
    installmentAmount: Number(r.installment_amount),
    totalAmount: Number(r.total_amount),
    validUntil: r.valid_until,
    notes: r.notes,
    status: r.status,
    sentAt: r.sent_at,
    decidedAt: r.decided_at,
    decisionReason: r.decision_reason,
    contractId: r.contract_id,
    createdAt: r.created_at,
  };
}

export const PROPOSAL_COLUMNS =
  "id, number, opportunity_id, client_id, administrator_id, consortium_type, credit_amount, term_months, admin_fee_pct, reserve_fund_pct, insurance_monthly, adjustment_index, installment_amount, total_amount, valid_until, notes, status, sent_at, decided_at, decision_reason, contract_id, created_at";

export async function getOpportunityProposals(organizationId: string, opportunityId: string): Promise<CreditProposal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("credit_proposals")
    .select(PROPOSAL_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("opportunity_id", opportunityId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Raw[]).map(mapProposal);
}

export async function getProposal(organizationId: string, id: string): Promise<CreditProposal | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("credit_proposals").select(PROPOSAL_COLUMNS).eq("organization_id", organizationId).eq("id", id).maybeSingle();
  return data ? mapProposal(data as Raw) : null;
}
