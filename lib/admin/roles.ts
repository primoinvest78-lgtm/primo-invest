/**
 * Papéis e status reais do sistema — direto do enum `app_role` e
 * `member_status` do banco (não inventamos nenhum perfil novo, tipo
 * "Cliente" ou "Super Admin", que não existem como valor real).
 */

export const APP_ROLES = [
  "admin",
  "manager",
  "advisor",
  "operations",
  "finance",
  "compliance",
  "viewer",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Administrador",
  manager: "Gestor",
  advisor: "Assessor",
  operations: "Operacional",
  finance: "Financeiro",
  compliance: "Compliance",
  viewer: "Visualizador",
};

export const ROLE_DESCRIPTION: Record<AppRole, string> = {
  admin: "Acesso total ao sistema da PRIMO INVEST, incluindo usuários, permissões e configurações.",
  manager: "Visão de gestão sobre clientes, pipeline, relatórios e usuários.",
  advisor: "Atendimento e carteira de clientes no dia a dia.",
  operations: "Integrações, sincronizações e rotinas operacionais.",
  finance: "Acompanhamento financeiro e patrimonial.",
  compliance: "Auditoria, risco e conformidade.",
  viewer: "Somente leitura: consulta os dados, sem criar, editar ou excluir.",
};

export const MEMBER_STATUSES = ["active", "inactive", "invited"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = {
  active: "Ativo",
  inactive: "Inativo",
  invited: "Convite pendente",
};

export const MEMBER_STATUS_BADGE_CLASS: Record<MemberStatus, string> = {
  active: "border-primary/30 bg-primary/10 text-primary",
  inactive: "border-border bg-muted text-muted-foreground",
  invited: "border-warning/40 bg-warning/15 text-warning",
};

export function isAppRole(value: string): value is AppRole {
  return (APP_ROLES as readonly string[]).includes(value);
}

/**
 * As 17 permissões granulares reais (tabela `permissions`, já semeada
 * no banco) — código é sempre "<módulo>.read" ou "<módulo>.write".
 * `role_permissions` (quem tem cada uma) está vazia hoje: nenhuma
 * concessão foi configurada ainda. Não preenchemos isso sozinhos.
 */
export const PERMISSION_MODULE_LABEL: Record<string, string> = {
  ai: "Inteligência",
  audit: "Auditoria",
  clients: "Clientes",
  documents: "Documentos",
  integrations: "Integrações",
  notifications: "Notificações",
  organization: "Dados da instituição",
  reports: "Relatórios",
  users: "Usuários",
  wealth: "Patrimônio",
};

export const PERMISSION_MODULE_ORDER = [
  "organization",
  "users",
  "clients",
  "wealth",
  "documents",
  "reports",
  "integrations",
  "ai",
  "audit",
  "notifications",
];

/**
 * Acesso REAL de cada módulo hoje, como o código de fato aplica —
 * levantado lendo cada `lib/*\/permissions.ts` e as páginas de cada
 * módulo. A maioria não tem checagem de perfil nenhuma: qualquer
 * membro ativo da organização acessa (a única fronteira é
 * `is_org_member`, aplicada pelo RLS). Isto documenta o estado real,
 * não uma intenção — se o código mudar, esta tabela precisa mudar
 * junto.
 */
export type ModuleAccessRow = {
  module: string;
  allowedRoles: "all" | AppRole[];
  note?: string;
};

/** Banco: políticas restritivas da migração 20261127010000_viewer_read_only. */
const VIEWER_READ_ONLY = "Visualizador: somente leitura (não cria, edita nem exclui).";

export const MODULE_ACCESS: ModuleAccessRow[] = [
  { module: "Clientes", allowedRoles: "all", note: VIEWER_READ_ONLY },
  { module: "Leads", allowedRoles: "all", note: VIEWER_READ_ONLY },
  { module: "Oportunidades", allowedRoles: "all", note: VIEWER_READ_ONLY },
  { module: "Tarefas", allowedRoles: "all", note: VIEWER_READ_ONLY },
  { module: "Painel de Relacionamento", allowedRoles: "all", note: VIEWER_READ_ONLY },
  { module: "Patrimônio", allowedRoles: "all", note: VIEWER_READ_ONLY },
  { module: "Consórcios", allowedRoles: "all", note: VIEWER_READ_ONLY },
  { module: "Documentos", allowedRoles: "all", note: `${VIEWER_READ_ONLY} Pode abrir e baixar arquivos.` },
  {
    module: "Relatórios",
    allowedRoles: "all",
    note: `Emitir relatório Operacional/Executivo e excluir relatório ou modelo de outra pessoa: só Administrador e Gestor. ${VIEWER_READ_ONLY}`,
  },
  {
    module: "Integrações",
    allowedRoles: ["admin", "manager", "operations"],
    note: "Módulo inteiro bloqueado para os demais perfis.",
  },
  { module: "Inteligência", allowedRoles: "all", note: VIEWER_READ_ONLY },
  {
    module: "Administração",
    allowedRoles: ["admin", "manager"],
    note: "Visualizar usuários e auditoria: Administrador e Gestor. Alterar perfis, permissões e usuários: só Administrador.",
  },
];
