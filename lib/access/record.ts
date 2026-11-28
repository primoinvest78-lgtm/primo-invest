import type { SupabaseClient } from "@supabase/supabase-js";
import { headers } from "next/headers";

export type AccessEventKind = "login" | "logout" | "login_failed" | "password_recovery" | "link_login";
export type AccessMethod = "password" | "google" | "link" | "none";

/** Endereço e navegador da requisição, como chegam ao servidor do app. */
export async function requestFingerprint(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent") };
}

/**
 * Grava um evento de acesso (Etapa 2a) com o cliente Supabase informado —
 * no retorno do Google é o mesmo cliente que acabou de criar a sessão.
 * Nunca lança: entrar e sair não podem depender do histórico.
 */
export async function recordAccessEventWith(
  supabase: SupabaseClient,
  input: { event: AccessEventKind; method: AccessMethod; email?: string | null },
): Promise<void> {
  try {
    const { ip, userAgent } = await requestFingerprint();
    const { error } = await supabase.rpc("record_access_event", {
      p_event: input.event,
      p_method: input.method,
      p_email: input.event === "login_failed" ? (input.email ?? null) : null,
      p_ip: ip,
      p_user_agent: userAgent,
    });
    if (error) console.error("[acessos] gravação falhou:", error.code, error.message);
  } catch (e) {
    console.error("[acessos] gravação falhou:", e);
  }
}
