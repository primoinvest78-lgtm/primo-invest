/**
 * Controle de acesso do Report Center.
 *
 * A fronteira REAL de dados é a organização: toda tabela roda com RLS
 * `is_org_member(organization_id)` e toda query de `lib/data/*` filtra
 * por `organization_id`. As regras deste arquivo são a camada de cima —
 * quem, dentro da organização, pode emitir o quê e apagar o quê.
 *
 * Nenhuma delas substitui a checagem de escopo feita nas actions
 * (`assertClientInOrganization`): um cliente de outra organização é
 * barrado pelo banco antes de qualquer regra daqui ser avaliada.
 */

import { can, PERMISSION, type PermissionList } from "@/lib/auth/permissions";
import { INTERNAL_ONLY_TYPES, REPORT_TYPES, type ReportType } from "@/lib/reports/types";

/** Permissão "Gerir relatórios" da matriz (Etapa 2d). */
export function isManagementRole(perms: PermissionList): boolean {
  return can(perms, PERMISSION.reportsManage);
}

/**
 * Relatórios Operacional e Executivo expõem a operação inteira
 * (produtividade da equipe, pipeline consolidado, ranking de clientes).
 * Só papéis de gestão emitem esses.
 */
export function canGenerateType(perms: PermissionList, type: ReportType): boolean {
  // Etapa 4d: o relatório financeiro segue a permissão do Financeiro, não a de gestão.
  if (type === "financeiro") return can(perms, PERMISSION.financeRead);
  if (INTERNAL_ONLY_TYPES.includes(type)) return isManagementRole(perms);
  return true;
}

/** Tipos que este perfil pode emitir (lista calculada no servidor). */
export function allowedReportTypes(perms: PermissionList): ReportType[] {
  return REPORT_TYPES.filter((t) => canGenerateType(perms, t));
}

export function canDeleteReport(
  perms: PermissionList,
  userId: string,
  reportCreatedById: string | null,
): boolean {
  return isManagementRole(perms) || reportCreatedById === userId;
}

/** Templates são ativo compartilhado da casa — só gestão remove. */
export function canDeleteTemplate(
  perms: PermissionList,
  userId: string,
  templateCreatedById: string | null,
): boolean {
  return isManagementRole(perms) || templateCreatedById === userId;
}

export function assertCanGenerateType(perms: PermissionList, type: ReportType) {
  if (!canGenerateType(perms, type)) {
    throw new Error(
      "Seu perfil não tem permissão para emitir este tipo de relatório. Fale com a administração.",
    );
  }
}
