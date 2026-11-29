import { redirect } from "next/navigation";
import { cache } from "react";

import { ALL_PERMISSIONS } from "@/lib/auth/permissions";
import { isAuthBypassEnabled } from "@/lib/dev/auth-bypass";
import { createClient } from "@/lib/supabase/server";

export type ActiveMembership = {
  userId: string;
  organizationId: string;
  role: string;
  fullName: string | null;
  email: string | null;
  /** Permissões vindas da matriz (role_permissions) — ver lib/auth/permissions.ts. */
  permissions: string[];
};

/**
 * Resolve o usuário logado e sua organização ativa (primeiro membership
 * "active"). Lança se não houver sessão ou membership — as rotas do grupo
 * (app) já são protegidas pelo middleware, então isso só dispara em uso
 * indevido (ex.: chamado fora de uma rota autenticada).
 *
 * Memoizado com React cache(): o layout do grupo (app) já chama isso pra
 * proteger a rota, e cada página volta a chamar pra pegar organizationId.
 * Sem cache(), isso disparava 2x as 3 chamadas ao Supabase (auth.getUser +
 * organization_members + profiles) na mesma requisição — 6 round-trips
 * sequenciais em vez de 3. cache() garante que a segunda chamada, dentro
 * do mesmo request, reaproveita a promise da primeira.
 */
/** Conta logada, mas sem vínculo ativo com nenhuma organização. */
export const NO_ACTIVE_ORGANIZATION = "Usuário sem organização ativa vinculada.";

export const requireActiveMembership = cache(async function requireActiveMembership(): Promise<ActiveMembership> {
  // Ver lib/dev/auth-bypass.ts — só ativa fora de produção e com a env var
  // explícita. Retorna uma membership falsa sem chamar o Supabase.
  if (isAuthBypassEnabled()) {
    return {
      userId: "00000000-0000-0000-0000-000000000000",
      organizationId: "00000000-0000-0000-0000-000000000000",
      role: "admin",
      fullName: "Dev Bypass",
      email: "dev-bypass@local.test",
      permissions: [...ALL_PERMISSIONS],
    };
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Nenhuma sessão ativa.");
  }

  // Verificação em duas etapas (Etapa 2c): quem cadastrou o aplicativo, ou
  // tem perfil obrigatório, precisa digitar o código nesta sessão. O banco
  // já nega os dados sem o código (mfa_satisfied); aqui a pessoa é levada
  // à tela certa em vez de ver telas vazias.
  const { data: mfa, error: mfaError } = await supabase.rpc("my_mfa_status");
  if (mfaError) {
    console.error("[sessão] falha ao consultar a verificação em duas etapas:", mfaError.code, mfaError.message);
  }
  const mfaRow = (Array.isArray(mfa) ? mfa[0] : mfa) as { needs_verification?: boolean } | null;
  if (mfaRow?.needs_verification) {
    redirect("/verificacao");
  }

  const { data: membership, error } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .eq("status", "active")
    // Acesso provisório vencido não conta — o banco já recusa os dados
    // (is_org_member/has_org_role); aqui a pessoa cai em /sem-acesso.
    .or(`access_expires_at.is.null,access_expires_at.gt.${new Date().toISOString()}`)
    .limit(1)
    .maybeSingle();

  // Falha de consulta (rede/banco) não é "conta sem acesso": antes ela
  // mandava a pessoa para /sem-acesso como se tivesse sido bloqueada.
  // Agora cai na tela de erro, que oferece tentar de novo.
  if (error) {
    console.error("[sessão] falha ao consultar o vínculo com a organização:", error.code, error.message);
    throw new Error("Não foi possível confirmar o seu acesso agora. Tente de novo em instantes.");
  }
  if (!membership) {
    throw new Error(NO_ACTIVE_ORGANIZATION);
  }

  // E-mail vem da autenticação: a coluna profiles.email não é legível
  // pelo app (migration 20261128070000 — e-mail de colegas protegido).
  const [{ data: profile }, { data: perms, error: permsError }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    // Matriz de permissões (Etapa 2d): uma consulta por requisição.
    supabase.rpc("my_permissions", { p_org_id: membership.organization_id }),
  ]);
  if (permsError) {
    console.error("[sessão] falha ao consultar as permissões:", permsError.code, permsError.message);
  }

  return {
    userId: user.id,
    organizationId: membership.organization_id,
    role: membership.role,
    fullName: profile?.full_name ?? null,
    email: user.email ?? null,
    permissions: Array.isArray(perms) ? (perms as unknown[]).map(String) : [],
  };
});
