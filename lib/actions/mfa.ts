"use server";

import { canManageAdmin, canViewAdmin } from "@/lib/admin/permissions";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";

export type MfaOverview = {
  required: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
  currentUserId: string;
  currentUserHasFactor: boolean;
  currentSessionVerified: boolean;
  members: { userId: string; hasFactor: boolean; since: string | null }[];
};

/** Situação da verificação em duas etapas na Primo Invest (Etapa 2c). */
export async function fetchMfaOverview(): Promise<MfaOverview> {
  const { organizationId, userId, permissions } = await requireActiveMembership();
  if (!canViewAdmin(permissions)) throw new Error("Seu perfil não tem acesso a esta configuração.");
  const supabase = await createClient();
  const [settings, members, mine] = await Promise.all([
    supabase.rpc("get_security_settings", { p_org_id: organizationId }),
    supabase.rpc("member_mfa_status", { p_org_id: organizationId }),
    supabase.rpc("my_mfa_status"),
  ]);
  if (settings.error) throw settings.error;
  if (members.error) throw members.error;
  if (mine.error) throw mine.error;
  const s = (settings.data ?? [])[0] as { mfa_required_roles: string[] | string; updated_at: string; updated_by_name: string | null } | undefined;
  const roles = Array.isArray(s?.mfa_required_roles)
    ? s.mfa_required_roles
    : String(s?.mfa_required_roles ?? "{}").replace(/[{}]/g, "").split(",").filter(Boolean);
  const me = (mine.data ?? [])[0] as { has_verified_factor: boolean; aal: string } | undefined;
  return {
    required: roles.includes("admin"),
    updatedAt: s?.updated_at ?? null,
    updatedByName: s?.updated_by_name ?? null,
    currentUserId: userId,
    currentUserHasFactor: Boolean(me?.has_verified_factor),
    currentSessionVerified: me?.aal === "aal2",
    members: ((members.data ?? []) as { user_id: string; has_verified_factor: boolean; verified_since: string | null }[]).map((m) => ({
      userId: m.user_id,
      hasFactor: m.has_verified_factor,
      since: m.verified_since,
    })),
  };
}

/** Liga/desliga a exigência para Administrador e Gestor. Só o Administrador, já verificado. */
export async function setMfaRequirement(enabled: boolean): Promise<void> {
  const { organizationId, permissions } = await requireActiveMembership();
  if (!can(permissions, PERMISSION.organizationWrite)) throw new Error("Só o Administrador muda esta configuração.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_mfa_requirement", { p_org_id: organizationId, p_required: enabled });
  if (error) throw new Error(error.message);
}

/** Zera o aplicativo autenticador de outra pessoa (perdeu o celular). Só o Administrador. */
export async function resetMemberMfa(targetUserId: string): Promise<number> {
  const { organizationId, permissions } = await requireActiveMembership();
  if (!canManageAdmin(permissions)) throw new Error("Só o Administrador zera a verificação em duas etapas.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reset_member_mfa", { p_org_id: organizationId, p_user_id: targetUserId });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}
