import { createClient } from "@/lib/supabase/server";

/** Opções do cadastro de posição (Nova posição): contas ativas e produtos. */
export async function getHoldingOptions(organizationId: string): Promise<{
  accounts: { id: string; label: string }[];
  products: { id: string; label: string }[];
}> {
  const supabase = await createClient();
  const [accountsRes, productsRes] = await Promise.all([
    supabase
      .from("financial_accounts")
      .select("id, account_name, institution_name, status, client:clients(full_name)")
      .eq("organization_id", organizationId)
      .neq("status", "closed")
      .order("account_name"),
    supabase
      .from("investment_products")
      .select("id, name, product_type, is_active")
      .or(`organization_id.eq.${organizationId},organization_id.is.null`)
      .order("name"),
  ]);
  if (accountsRes.error) throw accountsRes.error;
  if (productsRes.error) throw productsRes.error;
  type RawAccount = { id: string; account_name: string | null; institution_name: string | null; client: { full_name: string } | null };
  return {
    accounts: ((accountsRes.data ?? []) as unknown as RawAccount[]).map((a) => ({
      id: a.id,
      label: [a.account_name ?? "Conta", a.institution_name, a.client?.full_name].filter(Boolean).join(" · "),
    })),
    products: ((productsRes.data ?? []) as { id: string; name: string; product_type: string; is_active: boolean | null }[])
      .filter((p) => p.is_active !== false)
      .map((p) => ({ id: p.id, label: `${p.name} · ${p.product_type}` })),
  };
}
