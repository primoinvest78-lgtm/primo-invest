import { can, PERMISSION, type PermissionList } from "@/lib/auth/permissions";

/**
 * Centro de Administração — perguntas à matriz de permissões (Etapa 2d).
 * O banco aplica as mesmas permissões (has_permission); aqui só servem para
 * a tela e para mensagens claras.
 */
export function canViewAdmin(perms: PermissionList): boolean {
  return can(perms, PERMISSION.usersRead);
}

export function canManageAdmin(perms: PermissionList): boolean {
  return can(perms, PERMISSION.usersWrite);
}

export function assertCanViewAdmin(perms: PermissionList) {
  if (!canViewAdmin(perms)) {
    throw new Error("Seu perfil não tem acesso à Administração. Fale com um administrador.");
  }
}
