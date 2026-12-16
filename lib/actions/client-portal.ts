"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";
import { getRequestOrigin } from "@/lib/utils/request-origin";

/**
 * Área do Cliente. Liberar/suspender: administrador e gestor (o banco confere de
 * novo). O convite usa o mesmo link de acesso da equipe; nenhuma configuração
 * global de autenticação é alterada.
 */

type Result = { ok: true; message?: string } | { ok: false; error: string };

const INVITE_ERROR: Record<string, string> = {
  over_email_send_rate_limit: "O limite de e-mails por hora foi atingido. Aguarde alguns minutos e tente de novo.",
  signup_disabled: "O cadastro de novas contas está desligado no Supabase.",
  email_address_invalid: "Esse e-mail não é válido.",
};

function friendly(error: { code?: string; message: string }, fallback: string) {
  if (error.code === "P0001") return error.message;
  if (error.code === "42501") return "Seu perfil não tem permissão para esta ação.";
  return unexpectedFailure(error, fallback);
}

export async function grantClientPortalAccess(clientId: string, rawEmail: string): Promise<Result> {
  const { permissions } = await requireActiveMembership();
  if (!can(permissions, PERMISSION.clientPortalWrite)) return { ok: false, error: "Seu perfil não libera a Área do Cliente." };
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Informe um e-mail válido." };

  // Mesmo link de acesso do convite da equipe: cria a conta (se ainda não existir)
  // e leva a pessoa a definir a senha. O fluxo implícito é necessário porque o
  // e-mail é aberto em outro navegador.
  const mailer = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: otpError } = await mailer.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: `${await getRequestOrigin()}/definir-senha` },
  });
  if (otpError) {
    console.error("[grantClientPortalAccess] signInWithOtp falhou:", otpError.code, otpError.message);
    return { ok: false, error: INVITE_ERROR[otpError.code ?? ""] ?? "Não foi possível enviar o link de acesso." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("grant_client_portal_access", { p_client_id: clientId, p_email: email });
  if (error) return { ok: false, error: friendly(error, "Não foi possível liberar a Área do Cliente.") };
  revalidatePath("/cartas-de-credito/area-do-cliente");
  if (data === "not_found") return { ok: false, error: "O e-mail foi enviado, mas a conta ainda não apareceu. Tente de novo em instantes." };
  return {
    ok: true,
    message: data === "reactivated" ? "Acesso reativado e novo link enviado ao cliente." : "Acesso liberado. O cliente recebeu o link para criar a senha.",
  };
}

export async function setClientPortalStatus(accessId: string, active: boolean, reason: string): Promise<Result> {
  const { permissions } = await requireActiveMembership();
  if (!can(permissions, PERMISSION.clientPortalWrite)) return { ok: false, error: "Seu perfil não altera a Área do Cliente." };
  if (!active && !reason.trim()) return { ok: false, error: "Informe o motivo da suspensão." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_client_portal_status", { p_access_id: accessId, p_active: active, p_reason: reason.trim() || null });
  if (error) return { ok: false, error: friendly(error, "Não foi possível alterar o acesso.") };
  revalidatePath("/cartas-de-credito/area-do-cliente");
  return { ok: true, message: active ? "Acesso reativado." : "Acesso suspenso." };
}

/** Link temporário (60 s) de um documento liberado ao cliente — conferido no banco. */
export async function getPortalDocumentUrl(documentId: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc("portal_document_path", { p_document_id: documentId });
  if (error) return { ok: false, error: unexpectedFailure(error, "Não foi possível abrir o documento.") };
  if (!path) return { ok: false, error: "Documento não disponível." };
  const { data, error: urlError } = await supabase.storage.from("documents").createSignedUrl(path as string, 60);
  if (urlError || !data) return { ok: false, error: unexpectedFailure(error, "Não foi possível abrir o documento.") };
  return { ok: true, url: data.signedUrl };
}

/* ── Etapa 7b: envio de documentos pelo cliente e conferência ────── */

/** O cliente registra o arquivo que acabou de subir para a pasta dele (o banco confere tudo). */
export async function submitPortalDocument(input: {
  storagePath: string; title: string; fileName: string; mimeType: string | null; fileSize: number; requestId: string | null; contractId: string | null;
}): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_submit_document", {
    p: {
      storage_path: input.storagePath, title: input.title, file_name: input.fileName, mime_type: input.mimeType,
      file_size: input.fileSize, request_id: input.requestId, contract_id: input.contractId,
    },
  });
  if (error) return { ok: false, error: friendly(error, "Não foi possível registrar o envio. Tente de novo.") };
  revalidatePath("/cliente", "layout");
  return { ok: true, message: "Documento enviado. A equipe vai conferir e você acompanha aqui." };
}

/** A equipe aceita (vira documento do Cofre, oculto ao cliente) ou recusa com motivo. */
export async function reviewClientSubmission(id: string, accept: boolean, note: string): Promise<Result> {
  await requireActiveMembership();
  if (!accept && note.trim().length < 5) return { ok: false, error: "Explique ao cliente o motivo da recusa (mínimo 5 caracteres)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_client_submission", { p_id: id, p_accept: accept, p_note: note.trim() || null, p_doc_type: null });
  if (error) return { ok: false, error: friendly(error, "Não foi possível conferir o envio.") };
  revalidatePath("/cartas-de-credito/area-do-cliente");
  return { ok: true, message: accept ? "Envio aceito: o documento entrou no Cofre (oculto ao cliente até alguém liberar)." : "Envio recusado. O cliente vê o motivo e pode enviar de novo." };
}

/** Link temporário (60 s) para a equipe abrir o arquivo enviado pelo cliente. */
export async function getSubmissionFileUrl(id: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const { organizationId } = await requireActiveMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.from("client_document_submissions").select("storage_path").eq("id", id).eq("organization_id", organizationId).maybeSingle();
  if (error || !data) return { ok: false, error: "Envio não encontrado." };
  const { data: signed, error: urlError } = await supabase.storage.from("documents").createSignedUrl((data as { storage_path: string }).storage_path, 60);
  if (urlError || !signed) return { ok: false, error: "Não foi possível abrir o arquivo." };
  return { ok: true, url: signed.signedUrl };
}
