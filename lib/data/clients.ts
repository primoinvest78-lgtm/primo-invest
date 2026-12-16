import { createClient } from "@/lib/supabase/server";
import { todayInBrasilia } from "@/lib/utils/date-br";

export type ClientListItem = {
  id: string;
  fullName: string;
  status: string;
  assignedAdvisorName: string | null;
  tags: { id: string; name: string; color: string | null }[];
  netWorth: number;
  riskProfile: "vigente" | "vencido" | "inexistente";
};

type RawClientListRow = {
  id: string;
  full_name: string;
  status: string;
  assigned_advisor: { full_name: string | null } | null;
  client_tags: { tags: { id: string; name: string; color: string | null } | null }[];
  financial_accounts: { holdings: { valuation: number | null }[] }[];
  consortium_contracts: { credit_amount: number | null; status: string }[];
  liabilities: { outstanding_amount: number | null; status: string }[];
  client_risk_profiles: { valid_from: string; valid_until: string | null; created_at?: string }[];
};

function resolveRiskStatus(
  profiles: { valid_from: string; valid_until: string | null; created_at?: string }[],
): "vigente" | "vencido" | "inexistente" {
  if (profiles.length === 0) return "inexistente";
  const latest = [...profiles].sort((a, b) => b.valid_from.localeCompare(a.valid_from) || (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0];
  if (latest.valid_until && latest.valid_until < todayInBrasilia()) {
    return "vencido";
  }
  return "vigente";
}

export async function listClients(organizationId: string): Promise<ClientListItem[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("clients")
    .select(
      `
      id, full_name, status,
      assigned_advisor:profiles!clients_assigned_advisor_id_fkey(full_name),
      client_tags(tags(id, name, color)),
      financial_accounts(holdings(valuation)),
      consortium_contracts(credit_amount, status),
      liabilities(outstanding_amount, status),
      client_risk_profiles(valid_from, valid_until, created_at)
    `,
    )
    .eq("organization_id", organizationId)
    .order("full_name");

  if (error) throw error;

  const rows = (data ?? []) as unknown as RawClientListRow[];

  return rows.map((row) => {
    const holdingsTotal = (row.financial_accounts ?? []).reduce(
      (sum, account) =>
        sum + (account.holdings ?? []).reduce((s, h) => s + Number(h.valuation ?? 0), 0),
      0,
    );
    const consortiumTotal = (row.consortium_contracts ?? [])
      .filter((c) => c.status === "active")
      .reduce((sum, c) => sum + Number(c.credit_amount ?? 0), 0);
    const liabilitiesTotal = (row.liabilities ?? [])
      .filter((l) => l.status === "active")
      .reduce((sum, l) => sum + Number(l.outstanding_amount ?? 0), 0);

    return {
      id: row.id,
      fullName: row.full_name,
      status: row.status,
      assignedAdvisorName: row.assigned_advisor?.full_name ?? null,
      tags: (row.client_tags ?? []).flatMap((ct) => (ct.tags ? [ct.tags] : [])),
      netWorth: holdingsTotal + consortiumTotal - liabilitiesTotal,
      riskProfile: resolveRiskStatus(row.client_risk_profiles ?? []),
    };
  });
}

export type ClientEditRow = {
  id: string;
  full_name: string;
  preferred_name: string;
  email: string;
  phone: string;
  birth_date: string;
  status: string;
  assigned_advisor_id: string;
  document_number: string;
};

/** Dados do lápis na lista de clientes — consulta à parte porque listClients() também alimenta outras telas. */
export async function listClientEditRows(organizationId: string): Promise<ClientEditRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .select("id, full_name, preferred_name, email, phone, birth_date, status, assigned_advisor_id, document_number")
    .eq("organization_id", organizationId);
  if (error) throw error;
  return (data ?? []).map((c) => ({
    id: c.id,
    full_name: c.full_name,
    preferred_name: c.preferred_name ?? "",
    email: c.email ?? "",
    phone: c.phone ?? "",
    birth_date: c.birth_date ?? "",
    status: c.status,
    assigned_advisor_id: c.assigned_advisor_id ?? "",
    document_number: c.document_number ?? "",
  }));
}

export type ClientProfile = {
  id: string;
  household_id: string | null;
  assigned_advisor_id: string | null;
  full_name: string;
  preferred_name: string | null;
  document_number: string | null;
  birth_date: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  assigned_advisor: { id: string; full_name: string | null } | null;
  household: {
    id: string;
    name: string;
    description: string | null;
    household_members: {
      id: string;
      relationship: string | null;
      client: {
        id: string;
        full_name: string;
        financial_accounts: { holdings: { valuation: number | null }[] }[];
        wealth_goals: { id: string }[];
      } | null;
    }[];
  } | null;
  client_contacts: {
    id: string;
    contact_type: string;
    value: string;
    label: string | null;
    is_primary: boolean;
  }[];
  client_addresses: {
    id: string;
    address_type: string;
    postal_code: string | null;
    street: string | null;
    number: string | null;
    complement: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    is_primary: boolean;
  }[];
  client_tags: { tags: { id: string; name: string; color: string | null } | null }[];
  financial_accounts: {
    id: string;
    institution_name: string | null;
    account_name: string | null;
    account_type: string;
    currency: string;
    status: string;
    holdings: {
      id: string;
      quantity: number;
      average_price: number | null;
      current_price: number | null;
      valuation: number | null;
      as_of_date: string;
      investment_products: { name: string; product_type: string } | null;
    }[];
  }[];
  consortium_contracts: {
    id: string;
    administrator_name: string | null;
    contract_number: string | null;
    consortium_type: string | null;
    credit_amount: number | null;
    installment_amount: number | null;
    total_installments: number | null;
    paid_installments: number;
    status: string;
    start_date: string | null;
    end_date: string | null;
  }[];
  liabilities: {
    id: string;
    name: string;
    liability_type: string | null;
    outstanding_amount: number | null;
    interest_rate: number | null;
    monthly_payment: number | null;
    maturity_date: string | null;
    currency: string;
    status: string;
  }[];
  wealth_goals: {
    id: string;
    name: string;
    goal_type: string | null;
    target_amount: number | null;
    current_amount: number;
    target_date: string | null;
    priority: string;
    status: string;
    wealth_goal_accounts: {
      id: string;
      allocation_percentage: number | null;
      financial_accounts: { account_name: string | null } | null;
    }[];
  }[];
  client_risk_profiles: {
    id: string;
    risk_tolerance: string;
    investment_objective: string;
    investment_horizon: string;
    score: number | null;
    questionnaire_data: unknown;
    valid_from: string;
    valid_until: string | null;
    status: string;
    created_at: string;
  }[];
  interactions: {
    id: string;
    interaction_type: string;
    subject: string | null;
    description: string | null;
    occurred_at: string;
  }[];
  client_notes: {
    id: string;
    title: string | null;
    content: string;
    is_private: boolean;
    created_at: string;
  }[];
  tasks: {
    id: string;
    title: string;
    description: string | null;
    due_at: string | null;
    priority: string;
    status: string;
  }[];
  documents: {
    id: string;
    name: string;
    document_type: string | null;
    status: string;
    created_at: string;
    document_versions: {
      id: string;
      version_number: number;
      storage_path: string;
      file_size: number | null;
      mime_type: string | null;
      created_at: string;
    }[];
  }[];
  opportunities: {
    id: string;
    title: string;
    opportunity_type: string | null;
    estimated_value: number | null;
    expected_close_date: string | null;
    status: string;
    opportunity_stages: { name: string; position: number } | null;
  }[];
};

export async function getClientProfile(
  organizationId: string,
  clientId: string,
): Promise<ClientProfile | null> {
  const supabase = await createClient();

  const { data: client, error } = await supabase
    .from("clients")
    .select(
      `
      *,
      assigned_advisor:profiles!clients_assigned_advisor_id_fkey(id, full_name),
      household:households(id, name, description,
        household_members(id, relationship, client:clients(
          id, full_name,
          financial_accounts(holdings(valuation)),
          wealth_goals(id)
        ))
      ),
      client_contacts(*),
      client_addresses(*),
      client_tags(tags(id, name, color)),
      financial_accounts(*, holdings(*, investment_products(name, product_type))),
      consortium_contracts(*),
      liabilities(*),
      wealth_goals(*, wealth_goal_accounts(*, financial_accounts(account_name))),
      client_risk_profiles(*),
      interactions(*),
      client_notes:notes(*),
      tasks(*),
      documents(*, document_versions(*)),
      opportunities(*, opportunity_stages(name, position))
    `,
    )
    .eq("organization_id", organizationId)
    .eq("id", clientId)
    .maybeSingle();

  if (error) throw error;
  return client as unknown as ClientProfile | null;
}

export type WealthHistoryPoint = { month: string; value: number };

/**
 * Evolução patrimonial real, derivada de transactions (não é dado
 * inventado): soma acumulada de amount por mês, das contas do cliente.
 * Se não houver transactions suficientes, retorna array vazio — a UI
 * deve mostrar "dados insuficientes", nunca preencher com número falso.
 */
export async function getClientWealthHistory(
  organizationId: string,
  clientId: string,
): Promise<WealthHistoryPoint[]> {
  const supabase = await createClient();

  const { data: accounts, error: accountsError } = await supabase
    .from("financial_accounts")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("client_id", clientId);

  if (accountsError) throw accountsError;
  const accountIds = (accounts ?? []).map((a) => a.id);
  if (accountIds.length === 0) return [];

  const { data: transactions, error } = await supabase
    .from("transactions")
    .select("amount, transaction_date")
    .eq("organization_id", organizationId)
    .in("financial_account_id", accountIds)
    .order("transaction_date", { ascending: true });

  if (error) throw error;
  if (!transactions || transactions.length === 0) return [];

  const monthly = new Map<string, number>();
  for (const t of transactions) {
    const month = String(t.transaction_date).slice(0, 7);
    monthly.set(month, (monthly.get(month) ?? 0) + Number(t.amount ?? 0));
  }

  let cumulative = 0;
  return Array.from(monthly.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, value]) => {
      cumulative += value;
      return { month, value: cumulative };
    });
}

/** Contato do cliente para o botão Compartilhar (destinatário sugerido). */
export async function getClientContact(
  organizationId: string,
  clientId: string,
): Promise<{ id: string; full_name: string; phone: string | null; email: string | null } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .select("id, full_name, phone, email")
    .eq("organization_id", organizationId)
    .eq("id", clientId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export type ClientTimelineEvent = {
  occurredAt: string;
  kind: string;
  subtype: string | null;
  title: string | null;
  detail: string | null;
  amount: number | null;
  href: string | null;
  actorName: string | null;
};

/**
 * Linha do tempo única do cliente (Etapa 3b) — função client_timeline
 * (migration 20261128150000). Roda com as permissões de quem vê: cada
 * fonte respeita a regra de acesso da própria tabela.
 */
export async function getClientTimeline(clientId: string): Promise<ClientTimelineEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_timeline", { p_client_id: clientId, p_limit: 400 });
  if (error) throw error;
  return ((data ?? []) as {
    occurred_at: string;
    kind: string;
    subtype: string | null;
    title: string | null;
    detail: string | null;
    amount: number | string | null;
    href: string | null;
    actor_name: string | null;
  }[]).map((r) => ({
    occurredAt: r.occurred_at,
    kind: r.kind,
    subtype: r.subtype,
    title: r.title,
    detail: r.detail,
    amount: r.amount === null ? null : Number(r.amount),
    href: r.href,
    actorName: r.actor_name,
  }));
}
