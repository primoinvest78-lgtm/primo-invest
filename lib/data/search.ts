import { createClient } from "@/lib/supabase/server";

/**
 * Busca geral do topo (campo "Buscar clientes, investimentos e documentos…").
 * Cada consulta obedece às regras de acesso do banco: quem não pode ver um
 * módulo simplesmente não recebe resultados dele. Cada resultado leva à
 * página de origem.
 */

export type SearchHit = { id: string; title: string; subtitle: string; href: string };
export type SearchGroup = { key: string; label: string; hits: SearchHit[] };

/** Tira os caracteres que quebram o filtro do banco (vírgula, parênteses, curingas). */
export function cleanSearchTerm(raw: string): string {
  return raw.replace(/[,()%_*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

const LIMIT = 8;

export async function globalSearch(organizationId: string, raw: string): Promise<SearchGroup[]> {
  const q = cleanSearchTerm(raw);
  if (q.length < 2) return [];
  const like = `%${q}%`;
  const supabase = await createClient();

  const [clients, leads, opportunities, contracts, documents] = await Promise.all([
    supabase
      .from("clients")
      .select("id, full_name, document_number, email")
      .eq("organization_id", organizationId)
      .or(`full_name.ilike.${like},document_number.ilike.${like},email.ilike.${like},phone.ilike.${like}`)
      .order("full_name")
      .limit(LIMIT),
    supabase
      .from("leads")
      .select("id, name, email, status")
      .eq("organization_id", organizationId)
      .or(`name.ilike.${like},email.ilike.${like},phone.ilike.${like}`)
      .order("name")
      .limit(LIMIT),
    supabase
      .from("opportunities")
      .select("id, title, status")
      .eq("organization_id", organizationId)
      .ilike("title", like)
      .order("title")
      .limit(LIMIT),
    supabase
      .from("consortium_contracts")
      .select("id, contract_number, group_number, quota_number, administrator_name")
      .eq("organization_id", organizationId)
      .or(`contract_number.ilike.${like},group_number.ilike.${like},quota_number.ilike.${like},administrator_name.ilike.${like}`)
      .limit(LIMIT),
    supabase
      .from("documents")
      .select("id, name, category")
      .eq("organization_id", organizationId)
      .ilike("name", like)
      .order("name")
      .limit(LIMIT),
  ]);

  const groups: SearchGroup[] = [
    {
      key: "clientes",
      label: "Clientes",
      hits: ((clients.data ?? []) as { id: string; full_name: string; document_number: string | null; email: string | null }[]).map((c) => ({
        id: c.id,
        title: c.full_name,
        subtitle: [c.document_number, c.email].filter(Boolean).join(" · ") || "Cliente",
        href: `/clientes/${c.id}`,
      })),
    },
    {
      key: "cartas",
      label: "Cartas de Crédito",
      hits: ((contracts.data ?? []) as { id: string; contract_number: string | null; group_number: string | null; quota_number: string | null; administrator_name: string | null }[]).map((k) => ({
        id: k.id,
        title: `Grupo ${k.group_number ?? "?"} · cota ${k.quota_number ?? "?"}`,
        subtitle: [k.contract_number ? `Contrato ${k.contract_number}` : null, k.administrator_name].filter(Boolean).join(" · "),
        href: `/cartas-de-credito/carteira/${k.id}`,
      })),
    },
    {
      key: "leads",
      label: "Leads",
      hits: ((leads.data ?? []) as { id: string; name: string; email: string | null }[]).map((l) => ({
        id: l.id,
        title: l.name,
        subtitle: l.email ?? "Lead",
        href: `/leads/${l.id}`,
      })),
    },
    {
      key: "oportunidades",
      label: "Oportunidades",
      hits: ((opportunities.data ?? []) as { id: string; title: string; status: string }[]).map((o) => ({
        id: o.id,
        title: o.title,
        subtitle: o.status === "won" ? "Ganha" : o.status === "lost" ? "Perdida" : "Em aberto",
        href: `/oportunidades/${o.id}`,
      })),
    },
    {
      key: "documentos",
      label: "Documentos",
      hits: ((documents.data ?? []) as { id: string; name: string; category: string | null }[]).map((d) => ({
        id: d.id,
        title: d.name,
        subtitle: "Cofre Digital",
        href: `/documentos/cofre?documento=${d.id}`,
      })),
    },
  ];
  return groups;
}
