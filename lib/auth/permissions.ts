/**
 * Permissões da Primo Invest (Etapa 2d) — a matriz da Administração
 * (role_permissions) é a FONTE ÚNICA. O banco aplica as mesmas permissões
 * com has_permission(); o app só as consulta para mostrar ou esconder
 * botões e dar mensagens claras. Lista carregada uma vez por requisição em
 * requireActiveMembership() (rpc my_permissions).
 *
 * Fora da matriz, de propósito: "Visualizador é somente leitura" (regra
 * fixa do perfil) e "quem muda a matriz é o Administrador".
 */
export const PERMISSION = {
  usersRead: "users.read",
  usersWrite: "users.write",
  organizationWrite: "organization.write",
  auditRead: "audit.read",
  clientPortalWrite: "client_portal.write",
  paymentsWrite: "payments.write",
  integrationsWrite: "integrations.write",
  reportsManage: "reports.manage",
  engineOperate: "consortium_engine.operate",
  engineGovern: "consortium_engine.govern",
  clientsCorrectDocument: "clients.correct_document",
  financeRead: "finance.read",
  financeWrite: "finance.write",
  financeClose: "finance.close",
  commercialTargets: "commercial.targets",
} as const;

export type PermissionCode = (typeof PERMISSION)[keyof typeof PERMISSION];

export const ALL_PERMISSIONS: readonly PermissionCode[] = Object.values(PERMISSION);

export type PermissionList = readonly string[];

export function can(perms: PermissionList | null | undefined, code: PermissionCode): boolean {
  return Boolean(perms?.includes(code));
}
