"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";

export type ClientProfileFields = {
  full_name: string;
  preferred_name: string;
  email: string;
  phone: string;
  birth_date: string;
  status: string;
  assigned_advisor_id: string;
  document_number: string;
};

/**
 * Edição do cadastro do cliente com motivo (Etapa 3d). Toda a regra
 * (motivo, permissão do CPF/CNPJ, duplicidade, Visualizador) é aplicada no
 * banco — update_client_profile. A mensagem do banco já vem em português e
 * é devolvida como está (lançar a trocaria por aviso genérico em produção).
 */
export async function updateClientProfile(input: {
  clientId: string;
  fields: Partial<ClientProfileFields>;
  reason: string;
}): Promise<{ ok: true; status: "updated" | "corrected" | "unchanged" } | { ok: false; error: string }> {
  await requireActiveMembership();
  const supabase = await createClient();
  const fields = Object.fromEntries(
    Object.entries(input.fields).map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? null : v]),
  );
  const { data, error } = await supabase.rpc("update_client_profile", {
    p: { client_id: input.clientId, fields, reason: input.reason },
  });
  if (error) {
    if (error.code === "P0001") return { ok: false, error: error.message };
    return { ok: false, error: unexpectedFailure(error, "Não foi possível salvar o cadastro. Nada foi gravado — tente de novo.") };
  }
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${input.clientId}`);
  return { ok: true, status: data as "updated" | "corrected" | "unchanged" };
}
