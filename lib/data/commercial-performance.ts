import { getTeamDirectory, type TeamMember } from "@/lib/data/credit-letters";
import { createClient } from "@/lib/supabase/server";
import type { PerfData } from "@/lib/utils/commercial-performance";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { addMonths, lastMonths } from "@/lib/utils/finance";

/**
 * Dados do Desempenho comercial (Etapa 5b): os últimos 12 meses de
 * operações de carta, oportunidades, propostas, leads e metas — lidos das
 * tabelas oficiais de cada módulo, sem cópia. Datas convertidas para o
 * dia em Brasília.
 */

const day = (iso: string | null) => (iso ? (iso.length === 10 ? iso : todayInBrasilia(new Date(iso))) : null);

export type CommercialPerformanceData = { data: PerfData; team: TeamMember[]; months: string[]; today: string };

export async function getCommercialPerformance(organizationId: string): Promise<CommercialPerformanceData> {
  const today = todayInBrasilia();
  const months = lastMonths(today, 12);
  const since = `${months[0]}-01`;
  const sinceIso = new Date(`${addMonths(since, -1)}T00:00:00Z`).toISOString();
  const supabase = await createClient();

  const [opsRes, oppsRes, propsRes, leadsRes, targetsRes, team] = await Promise.all([
    supabase
      .from("consortium_contracts")
      .select("responsible_id, created_at, credit_amount, status")
      .eq("organization_id", organizationId)
      .gte("created_at", sinceIso),
    supabase
      .from("opportunities")
      .select("id, assigned_advisor_id, created_at, closed_at, status")
      .eq("organization_id", organizationId),
    supabase
      .from("credit_proposals")
      .select("opportunity_id, sent_at, decided_at, status")
      .eq("organization_id", organizationId)
      .gte("created_at", sinceIso),
    supabase
      .from("leads")
      .select("assigned_advisor_id, created_at, converted_at")
      .eq("organization_id", organizationId)
      .gte("created_at", sinceIso),
    supabase
      .from("sales_targets")
      .select("member_user_id, month, credit_target, operations_target")
      .eq("organization_id", organizationId)
      .gte("month", since),
    getTeamDirectory(organizationId),
  ]);
  for (const r of [opsRes, oppsRes, propsRes, leadsRes, targetsRes]) if (r.error) throw r.error;

  type Opp = { id: string; assigned_advisor_id: string | null; created_at: string; closed_at: string | null; status: string };
  const opps = (oppsRes.data ?? []) as Opp[];
  const advisorOf = new Map(opps.map((o) => [o.id, o.assigned_advisor_id]));

  const data: PerfData = {
    operations: ((opsRes.data ?? []) as { responsible_id: string | null; created_at: string; credit_amount: number | string | null; status: string }[])
      .filter((o) => !["proposal", "cancelled"].includes(o.status))
      .map((o) => ({ memberId: o.responsible_id, date: day(o.created_at)!, credit: Number(o.credit_amount ?? 0) })),
    opportunities: opps.map((o) => ({ memberId: o.assigned_advisor_id, createdOn: day(o.created_at)!, closedOn: day(o.closed_at), status: o.status })),
    proposals: ((propsRes.data ?? []) as { opportunity_id: string; sent_at: string | null; decided_at: string | null; status: string }[]).map((p) => ({
      memberId: advisorOf.get(p.opportunity_id) ?? null,
      sentOn: day(p.sent_at),
      decidedOn: day(p.decided_at),
      status: p.status,
    })),
    leads: ((leadsRes.data ?? []) as { assigned_advisor_id: string | null; created_at: string; converted_at: string | null }[]).map((l) => ({
      memberId: l.assigned_advisor_id,
      createdOn: day(l.created_at)!,
      convertedOn: day(l.converted_at),
    })),
    targets: ((targetsRes.data ?? []) as { member_user_id: string; month: string; credit_target: number | string; operations_target: number }[]).map((t) => ({
      memberId: t.member_user_id,
      month: t.month.slice(0, 7),
      credit: Number(t.credit_target),
      operations: t.operations_target,
    })),
  };
  return { data, team, months, today };
}

export type SalesTarget = { id: string; memberId: string; month: string; creditTarget: number; operationsTarget: number; notes: string | null };

export async function getSalesTargets(organizationId: string): Promise<SalesTarget[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_targets")
    .select("id, member_user_id, month, credit_target, operations_target, notes")
    .eq("organization_id", organizationId)
    .order("month", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as { id: string; member_user_id: string; month: string; credit_target: number | string; operations_target: number; notes: string | null }[]).map((t) => ({
    id: t.id,
    memberId: t.member_user_id,
    month: t.month.slice(0, 7),
    creditTarget: Number(t.credit_target),
    operationsTarget: t.operations_target,
    notes: t.notes,
  }));
}
