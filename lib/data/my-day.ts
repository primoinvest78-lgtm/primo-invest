import { createClient } from "@/lib/supabase/server";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { buildMyDay, type MyDayInput } from "@/lib/utils/my-day";

const UNPAID = ["paid", "exempt", "cancelled", "amortized"];

/**
 * "Meu dia" (Etapa 7a): o que é da pessoa — tarefas dela, parcelas das
 * operações de que é responsável (sem responsável → Administrador/Gestor),
 * propostas e oportunidades em que é assessora, leads e clientes dela.
 * Só leitura; cada consulta obedece às regras de acesso do banco.
 */
export async function getMyDay(organizationId: string, userId: string, role: string) {
  const supabase = await createClient();
  const today = todayInBrasilia();
  const endOfToday = new Date(Date.parse(`${today}T00:00:00-03:00`) + 86_400_000).toISOString();
  const isManager = role === "admin" || role === "manager";
  const day = (iso: string | null) => (iso ? todayInBrasilia(new Date(iso)) : null);

  let contractsQ = supabase
    .from("consortium_contracts")
    .select("id, client:clients(full_name)")
    .eq("organization_id", organizationId)
    .not("status", "in", "(proposal,cancelled,transferred)");
  contractsQ = isManager ? contractsQ.or(`responsible_id.eq.${userId},responsible_id.is.null`) : contractsQ.eq("responsible_id", userId);

  const [tasksRes, contractsRes, oppsRes, leadsRes, clientsRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, due_at, priority")
      .eq("organization_id", organizationId)
      .eq("assigned_to", userId)
      .not("status", "in", "(completed,cancelled)")
      .lt("due_at", endOfToday),
    contractsQ,
    supabase
      .from("opportunities")
      .select("id, title, expected_close_date, updated_at, estimated_value")
      .eq("organization_id", organizationId)
      .eq("assigned_advisor_id", userId)
      .eq("status", "open"),
    supabase
      .from("leads")
      .select("id, name, created_at, status")
      .eq("organization_id", organizationId)
      .eq("assigned_advisor_id", userId)
      .eq("status", "Novo"),
    supabase
      .from("clients")
      .select("id, full_name, created_at, status")
      .eq("organization_id", organizationId)
      .eq("assigned_advisor_id", userId)
      .eq("status", "active"),
  ]);

  type K = { id: string; client: { full_name: string } | null };
  const contracts = (contractsRes.data ?? []) as unknown as K[];
  const opps = (oppsRes.data ?? []) as { id: string; title: string; expected_close_date: string | null; updated_at: string; estimated_value: number | string | null }[];
  const clients = (clientsRes.data ?? []) as { id: string; full_name: string; created_at: string }[];
  const clientIds = clients.map((c) => c.id);

  const [instRes, propsRes, interRes, riskRes] = await Promise.all([
    contracts.length
      ? supabase
          .from("consortium_installments")
          .select("id, consortium_contract_id, installment_number, due_date, amount, status")
          .in("consortium_contract_id", contracts.map((k) => k.id))
          .lte("due_date", today)
          .not("status", "in", `(${UNPAID.join(",")})`)
          .order("due_date", { ascending: true })
          .limit(300)
      : Promise.resolve({ data: [] }),
    opps.length
      ? supabase
          .from("credit_proposals")
          .select("id, number, opportunity_id, sent_at, credit_amount, client_id, status")
          .eq("organization_id", organizationId)
          .eq("status", "sent")
          .in("opportunity_id", opps.map((o) => o.id))
      : Promise.resolve({ data: [] }),
    clientIds.length
      ? supabase.from("interactions").select("client_id, occurred_at").in("client_id", clientIds).order("occurred_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    clientIds.length
      ? supabase
          .from("client_risk_profiles")
          .select("client_id, valid_until, valid_from, created_at")
          .in("client_id", clientIds)
          .order("valid_from", { ascending: false })
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const contractName = new Map(contracts.map((k) => [k.id, k.client?.full_name ?? "Cliente"]));
  const clientName = new Map(clients.map((c) => [c.id, c.full_name]));
  const lastContact = new Map<string, string>();
  for (const i of (interRes.data ?? []) as { client_id: string; occurred_at: string }[]) if (!lastContact.has(i.client_id)) lastContact.set(i.client_id, day(i.occurred_at)!);
  const latestRisk = new Map<string, string | null>();
  for (const r of (riskRes.data ?? []) as { client_id: string; valid_until: string | null }[]) if (!latestRisk.has(r.client_id)) latestRisk.set(r.client_id, r.valid_until);

  const propClientIds = [...new Set(((propsRes.data ?? []) as { client_id: string | null }[]).map((p) => p.client_id).filter(Boolean) as string[])].filter((id) => !clientName.has(id));
  if (propClientIds.length) {
    const { data } = await supabase.from("clients").select("id, full_name").in("id", propClientIds);
    for (const c of (data ?? []) as { id: string; full_name: string }[]) clientName.set(c.id, c.full_name);
  }

  const input: MyDayInput = {
    today,
    tasks: ((tasksRes.data ?? []) as { id: string; title: string; due_at: string | null; priority: string }[]).map((t) => ({ id: t.id, title: t.title, dueDate: day(t.due_at), priority: t.priority })),
    installments: ((instRes.data ?? []) as { id: string; consortium_contract_id: string; installment_number: number; due_date: string; amount: number | string; status: string }[])
      .filter((i) => !UNPAID.includes(i.status))
      .map((i) => ({ id: i.id, contractId: i.consortium_contract_id, clientName: contractName.get(i.consortium_contract_id) ?? "Cliente", number: i.installment_number, dueDate: i.due_date, amount: Number(i.amount ?? 0) })),
    proposals: ((propsRes.data ?? []) as { id: string; number: string; opportunity_id: string; sent_at: string | null; credit_amount: number | string; client_id: string | null }[])
      .filter((p) => p.sent_at)
      .map((p) => ({ id: p.id, number: p.number, opportunityId: p.opportunity_id, clientName: (p.client_id && clientName.get(p.client_id)) || "Cliente", sentOn: day(p.sent_at)!, amount: Number(p.credit_amount) })),
    opportunities: opps.map((o) => ({ id: o.id, title: o.title, expectedClose: o.expected_close_date, updatedOn: day(o.updated_at)!, value: o.estimated_value === null ? null : Number(o.estimated_value) })),
    leads: ((leadsRes.data ?? []) as { id: string; name: string; created_at: string; status: string }[]).map((l) => ({ id: l.id, name: l.name, createdOn: day(l.created_at)!, status: l.status })),
    clientsNoContact: clients.map((c) => ({ id: c.id, name: c.full_name, lastContact: lastContact.get(c.id) ?? null, createdOn: day(c.created_at)! })),
    riskExpired: [...latestRisk.entries()].filter(([, v]) => v).map(([id, v]) => ({ clientId: id, clientName: clientName.get(id) ?? "Cliente", validUntil: v!.slice(0, 10) })),
  };
  return buildMyDay(input, 12);
}

export type MyDayData = Awaited<ReturnType<typeof getMyDay>>;
