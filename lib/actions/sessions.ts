"use server";

import { canManageAdmin, canViewAdmin } from "@/lib/admin/permissions";
import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";

export type MemberSession = {
  sessionId: string;
  userId: string;
  personName: string;
  personKind: "equipe" | "cliente";
  memberStatus: string;
  createdAt: string;
  lastActivity: string;
  userAgent: string | null;
  ipAddress: string | null;
  isCurrent: boolean;
};

type RawSession = {
  session_id: string;
  user_id: string;
  person_name: string;
  person_kind: "equipe" | "cliente";
  member_status: string;
  created_at: string;
  last_activity: string;
  user_agent: string | null;
  ip_address: string | null;
  is_current: boolean;
};

/** Sessões abertas (aparelhos conectados) da equipe e dos clientes — Etapa 2b. */
export async function fetchMemberSessions(): Promise<MemberSession[]> {
  const { organizationId, permissions } = await requireActiveMembership();
  if (!canViewAdmin(permissions)) throw new Error("Seu perfil não tem acesso às sessões.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_member_sessions", { p_org_id: organizationId });
  if (error) throw error;
  return ((data ?? []) as RawSession[]).map((r) => ({
    sessionId: r.session_id,
    userId: r.user_id,
    personName: r.person_name,
    personKind: r.person_kind,
    memberStatus: r.member_status,
    createdAt: r.created_at,
    lastActivity: r.last_activity,
    userAgent: r.user_agent,
    ipAddress: r.ip_address,
    isCurrent: r.is_current,
  }));
}

/**
 * Encerra uma sessão (sessionId) ou todas as de uma pessoa (sem sessionId).
 * Só o Administrador. A sessão em uso nunca é encerrada por aqui.
 * Devolve quantas sessões foram encerradas.
 */
export async function revokeMemberSessions(input: { userId: string; sessionId?: string | null }): Promise<number> {
  const { organizationId, permissions } = await requireActiveMembership();
  if (!canManageAdmin(permissions)) throw new Error("Só o Administrador encerra sessões.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revoke_member_sessions", {
    p_org_id: organizationId,
    p_user_id: input.userId,
    p_session_id: input.sessionId ?? null,
  });
  if (error) throw error;
  return Number(data ?? 0);
}
