import { createClient } from "@/lib/supabase/server";
import { todayInBrasilia } from "@/lib/utils/date-br";
import type { MessageContext } from "@/lib/utils/message-templates";

const UNPAID = ["paid", "exempt", "cancelled", "amortized"];

/** Dados para as mensagens prontas de um cliente (Etapa 6b): próxima parcela em aberto e documentos a renovar. */
export async function getClientMessageContext(
  organizationId: string,
  clientId: string,
  senderName: string | null,
): Promise<{ ctx: MessageContext; phone: string | null; email: string | null } | null> {
  const supabase = await createClient();
  const today = todayInBrasilia();
  const { data: client } = await supabase
    .from("clients")
    .select("id, full_name, phone, email, birth_date")
    .eq("organization_id", organizationId)
    .eq("id", clientId)
    .maybeSingle();
  if (!client) return null;

  const { data: contracts } = await supabase
    .from("consortium_contracts")
    .select("id, group_number, quota_number")
    .eq("organization_id", organizationId)
    .eq("client_id", clientId)
    .not("status", "in", "(proposal,cancelled,transferred)");
  const ks = (contracts ?? []) as { id: string; group_number: string | null; quota_number: string | null }[];
  let nextInstallment: MessageContext["nextInstallment"] = null;
  if (ks.length) {
    const { data: inst } = await supabase
      .from("consortium_installments")
      .select("consortium_contract_id, installment_number, due_date, amount, status")
      .in("consortium_contract_id", ks.map((k) => k.id))
      .gte("due_date", today)
      .order("due_date")
      .limit(20);
    const next = ((inst ?? []) as { consortium_contract_id: string; installment_number: number; due_date: string; amount: number | string; status: string }[]).find(
      (i) => !UNPAID.includes(i.status),
    );
    if (next) {
      const k = ks.find((x) => x.id === next.consortium_contract_id)!;
      nextInstallment = {
        number: next.installment_number,
        dueDate: next.due_date,
        amount: Number(next.amount ?? 0),
        contractLabel: `grupo ${k.group_number ?? "?"}, cota ${k.quota_number ?? "?"}`,
      };
    }
  }

  const limit = new Date(Date.parse(`${today}T12:00:00Z`) + 60 * 86_400_000).toISOString().slice(0, 10);
  const { data: docs } = await supabase
    .from("documents")
    .select("name, expires_at, status")
    .eq("organization_id", organizationId)
    .eq("client_id", clientId)
    .not("expires_at", "is", null)
    .lte("expires_at", limit)
    .order("expires_at");
  const documents = ((docs ?? []) as { name: string; expires_at: string; status: string }[])
    .filter((d) => d.status !== "archived")
    .map((d) => ({ name: d.name, expiresAt: d.expires_at.slice(0, 10) }));

  return {
    ctx: { clientName: client.full_name, senderName, today, nextInstallment, documents, birthDate: client.birth_date },
    phone: client.phone,
    email: client.email,
  };
}

/** Destinatário sugerido do Compartilhar: o cliente do registro (nome, telefone e e-mail do cadastro). */
export async function getClientRecipient(
  organizationId: string,
  clientId: string | null,
): Promise<{ kind: "cliente"; clientId: string; name: string; phone: string | null; email: string | null } | null> {
  if (!clientId) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("clients")
    .select("id, full_name, phone, email")
    .eq("organization_id", organizationId)
    .eq("id", clientId)
    .maybeSingle();
  return data ? { kind: "cliente", clientId: data.id, name: data.full_name, phone: data.phone, email: data.email } : null;
}
