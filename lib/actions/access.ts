"use server";

import { recordAccessEventWith, type AccessEventKind, type AccessMethod } from "@/lib/access/record";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";

/**
 * Registra um evento de acesso (Etapa 2a). Nunca impede a pessoa de
 * entrar ou sair: se a gravação falhar, fica só o aviso no log do servidor.
 * O banco usa a sessão atual para saber QUEM (o e-mail vem da conta); o
 * e-mail informado aqui só vale para falha de senha.
 */
export async function recordAccessEvent(input: {
  event: AccessEventKind;
  method: AccessMethod;
  email?: string | null;
}): Promise<void> {
  await recordAccessEventWith(await createClient(), input);
}

export type AccessEventRow = {
  id: string;
  createdAt: string;
  userId: string | null;
  personName: string;
  personKind: "equipe" | "cliente" | "desconhecido";
  email: string | null;
  event: AccessEventKind;
  method: AccessMethod;
  ipAddress: string | null;
  userAgent: string | null;
};

type RawAccessEvent = {
  id: string;
  created_at: string;
  user_id: string | null;
  person_name: string;
  person_kind: "equipe" | "cliente" | "desconhecido";
  email: string | null;
  event: AccessEventKind;
  method: AccessMethod;
  ip_address: string | null;
  user_agent: string | null;
};

/** Histórico de acessos para a Administração (Administrador, Gestor e Compliance). */
export async function fetchAccessEvents(filters: {
  userId?: string | null;
  event?: AccessEventKind | null;
}): Promise<AccessEventRow[]> {
  const { organizationId, permissions } = await requireActiveMembership();
  if (!can(permissions, PERMISSION.auditRead)) throw new Error("Seu perfil não tem acesso ao histórico de acessos.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_access_events", {
    p_org_id: organizationId,
    p_user_id: filters.userId ?? null,
    p_event: filters.event ?? null,
    p_limit: 300,
  });
  if (error) throw error;
  return ((data ?? []) as RawAccessEvent[]).map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    userId: r.user_id,
    personName: r.person_name,
    personKind: r.person_kind,
    email: r.email,
    event: r.event,
    method: r.method,
    ipAddress: r.ip_address,
    userAgent: r.user_agent,
  }));
}
