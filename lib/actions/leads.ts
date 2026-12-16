"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";
import { expectRows, unexpectedFailure } from "@/lib/supabase/expect-rows";

export type NewLeadInput = {
  name: string;
  email: string;
  phone: string;
  source: string;
  interest: string;
  productInterest: string;
  estimatedNetWorth: number | null;
  objective: string;
  notes: string;
  assignedAdvisorId: string | null;
};

/**
 * Cadastro manual de lead (antes os leads só chegavam por integração ou
 * carga inicial). Entra como "Novo". Recusa lead em aberto com o mesmo
 * e-mail, para a mesma pessoa não aparecer duas vezes na esteira.
 */
export async function createLead(input: NewLeadInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const { organizationId, role } = await requireActiveMembership();
    if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
    const name = input.name.trim();
    if (name.length < 2) return { ok: false, error: "Informe o nome do lead." };
    const email = input.email.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "E-mail inválido." };
    const phone = input.phone.trim();
    if (!email && !phone) return { ok: false, error: "Informe pelo menos um contato: e-mail ou telefone." };
    if (input.estimatedNetWorth !== null && (!Number.isFinite(input.estimatedNetWorth) || input.estimatedNetWorth < 0)) {
      return { ok: false, error: "Patrimônio estimado inválido." };
    }
    const supabase = await createClient();
    if (email) {
      const { data: dup, error: dupError } = await supabase
        .from("leads")
        .select("id, name")
        .eq("organization_id", organizationId)
        .ilike("email", email)
        .not("status", "in", "(Convertido,Perdido)")
        .limit(1);
      if (dupError) return { ok: false, error: unexpectedFailure(dupError, "Não foi possível conferir se o lead já existe. Tente de novo.") };
      if (dup && dup.length) return { ok: false, error: `Já existe um lead em aberto com este e-mail: ${dup[0].name}.` };
    }
    const { data, error } = await supabase
      .from("leads")
      .insert({
        organization_id: organizationId,
        name,
        email: email || null,
        phone: phone || null,
        source: input.source || null,
        interest: input.interest.trim() || null,
        product_interest: input.productInterest.trim() || null,
        estimated_net_worth: input.estimatedNetWorth,
        objective: input.objective.trim() || null,
        notes: input.notes.trim() || null,
        assigned_advisor_id: input.assignedAdvisorId,
        status: "Novo",
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: unexpectedFailure(error, "Não foi possível cadastrar o lead. Tente de novo.") };
    revalidatePath("/leads");
    revalidatePath("/dashboard");
    return { ok: true, id: data.id };
  } catch (e) {
    return { ok: false, error: unexpectedFailure(e, "Não foi possível cadastrar o lead. Tente de novo.") };
  }
}

export async function updateLeadStatus(leadId: string, status: string, lostReason?: string) {
  const { organizationId } = await requireActiveMembership();
  const supabase = await createClient();

  const updates: Record<string, unknown> = { status };
  if (status === "Perdido") {
    updates.lost_reason = lostReason || null;
    updates.lost_at = new Date().toISOString();
  }

  const { error } = await expectRows(supabase
    .from("leads")
    .update(updates)
    .eq("id", leadId)
    .eq("organization_id", organizationId));

  if (error) throw error;

  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
}

export async function updateLeadProfile(
  leadId: string,
  input: {
    source: string | null;
    interest: string | null;
    productInterest: string | null;
    estimatedNetWorth: number | null;
    objective: string | null;
  },
) {
  const { organizationId } = await requireActiveMembership();
  const supabase = await createClient();

  const { error } = await expectRows(supabase
    .from("leads")
    .update({
      source: input.source || null,
      interest: input.interest || null,
      product_interest: input.productInterest || null,
      estimated_net_worth: input.estimatedNetWorth,
      objective: input.objective || null,
    })
    .eq("id", leadId)
    .eq("organization_id", organizationId));

  if (error) throw error;

  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
}

export async function createInteraction(
  leadId: string,
  input: { interactionType: string; subject: string; description: string },
) {
  const { organizationId, userId } = await requireActiveMembership();
  const supabase = await createClient();

  const { error } = await supabase.from("interactions").insert({
    organization_id: organizationId,
    lead_id: leadId,
    user_id: userId,
    interaction_type: input.interactionType,
    subject: input.subject || null,
    description: input.description || null,
    occurred_at: new Date().toISOString(),
  });

  if (error) throw error;

  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
}

export async function createLeadNote(leadId: string, input: { title: string; content: string }) {
  const { organizationId, userId } = await requireActiveMembership();
  const supabase = await createClient();

  const { error } = await supabase.from("notes").insert({
    organization_id: organizationId,
    lead_id: leadId,
    user_id: userId,
    title: input.title || null,
    content: input.content,
    is_private: false,
  });

  if (error) throw error;

  revalidatePath(`/leads/${leadId}`);
}

export async function convertLeadToClient(leadId: string) {
  const { organizationId } = await requireActiveMembership();
  const supabase = await createClient();

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select("id, name, email, phone, assigned_advisor_id, converted_client_id")
    .eq("id", leadId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (leadError) throw leadError;
  if (!lead) throw new Error("Lead não encontrado.");

  // Evita duplicação: se já foi convertido antes, retorna o cliente existente.
  if (lead.converted_client_id) {
    return lead.converted_client_id;
  }

  const { data: client, error: clientError } = await supabase
    .from("clients")
    .insert({
      organization_id: organizationId,
      assigned_advisor_id: lead.assigned_advisor_id,
      full_name: lead.name,
      email: lead.email,
      phone: lead.phone,
      status: "active",
    })
    .select("id")
    .single();

  if (clientError) throw clientError;

  const { error: updateError } = await expectRows(supabase
    .from("leads")
    .update({
      converted_client_id: client.id,
      status: "Convertido",
      converted_at: new Date().toISOString(),
    })
    .eq("id", leadId));

  if (updateError) throw updateError;

  // Preserva as oportunidades já associadas ao lead, migrando-as pro
  // cliente recém-criado — nunca perdidas na conversão.
  const { error: opportunitiesError } = await supabase
    .from("opportunities")
    .update({ client_id: client.id })
    .eq("lead_id", leadId)
    .is("client_id", null);

  if (opportunitiesError) throw opportunitiesError;

  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/clientes");

  return client.id as string;
}

export async function deleteLead(leadId: string) {
  const { organizationId } = await requireActiveMembership();
  const supabase = await createClient();

  const { error } = await expectRows(supabase
    .from("leads")
    .delete()
    .eq("id", leadId)
    .eq("organization_id", organizationId));

  if (error) throw error;

  revalidatePath("/leads");
}
