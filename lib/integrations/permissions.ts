import { can, PERMISSION, type PermissionList } from "@/lib/auth/permissions";

/** Integrações — permissão "Gerir integrações" da matriz (Etapa 2d). */
export function canAccessIntegrations(perms: PermissionList): boolean {
  return can(perms, PERMISSION.integrationsWrite);
}

export function assertCanAccessIntegrations(perms: PermissionList) {
  if (!canAccessIntegrations(perms)) {
    throw new Error(
      "Seu perfil não tem acesso às Integrações. Fale com a administração.",
    );
  }
}
