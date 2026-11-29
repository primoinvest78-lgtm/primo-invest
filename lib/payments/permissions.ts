import { can, PERMISSION, type PermissionList } from "@/lib/auth/permissions";

/** Pagamentos — permissão "Conciliar e confirmar pagamentos" da matriz (Etapa 2d). */
export function canAccessPayments(perms: PermissionList): boolean {
  return can(perms, PERMISSION.paymentsWrite);
}
