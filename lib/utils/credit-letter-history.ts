/**
 * Histórico e Auditoria das cartas — rótulos e comparação "antes → depois" de um
 * registro de auditoria. Funções puras, testadas em
 * lib/supabase/__tests__/credit-letter-history.test.ts.
 */

export const EVENT_LABEL: Record<string, string> = {
  operation_created: "Operação cadastrada",
  document_uploaded: "Documento enviado",
  transfer_confirmed: "Transferência confirmada",
  credit_tracking_opened: "Acompanhamento do crédito aberto",
  correction: "Correção com motivo",
  status_change: "Situação alterada",
  update: "Dados atualizados",
  installment_added: "Parcela registrada",
  payment: "Pagamento",
  contemplation: "Contemplação",
  bid_won: "Lance vencedor",
  adjustment: "Reajuste de parcela",
  negotiation: "Negociação de parcela",
};

/** Tabelas do módulo e o nome que aparece para a equipe. */
export const CREDIT_LETTER_AUDIT_TABLES: Record<string, string> = {
  consortium_contracts: "Carta / contrato",
  consortium_statements: "Extrato",
  consortium_installments: "Parcela",
  consortium_bids: "Lance",
  credit_letter_contemplations: "Contemplação documentada",
  credit_letter_transfers: "Transferência",
  documents: "Documento",
  consortium_credit_operations: "Crédito (pós-contemplação)",
  consortium_credit_requirements: "Requisito do crédito",
  consortium_guarantees: "Garantia",
  consortium_financial_movements: "Movimento financeiro",
  client_portal_access: "Área do Cliente",
  consortium_administrators: "Administradora",
  credit_letter_corrections: "Correção com motivo",
};

const FIELD_LABEL: Record<string, string> = {
  status: "Situação",
  notes: "Observações",
  client_id: "Cliente",
  credit_amount: "Crédito",
  group_number: "Grupo",
  quota_number: "Cota",
  administrator_id: "Administradora",
  administrator_name: "Administradora",
  operation_type: "Tipo de operação",
  origin_channel: "Canal de origem",
  origin_details: "Detalhes da origem",
  primo_role: "Papel da Primo Invest",
  primo_role_details: "Detalhes do papel da Primo Invest",
  responsible_id: "Responsável",
  category: "Categoria",
  total_installments: "Total de parcelas",
  installment_due_day: "Dia de vencimento",
  contemplated_at: "Data da contemplação",
  amount: "Valor",
  paid_amount: "Valor pago",
  paid_at: "Pago em",
  due_date: "Vencimento",
  updated_credit: "Crédito atualizado",
  outstanding_balance: "Saldo devedor",
  contemplation_status: "Situação da contemplação",
  verification_status: "Validação",
  transfer_status: "Situação da transferência",
  usage_status: "Utilização do crédito",
  minutes_document_id: "Ata vinculada",
  administrator_declaration_document_id: "Declaração vinculada",
  client_visible: "Liberado ao cliente",
  credit_letter_doc_type: "Tipo do documento",
  name: "Nome",
  used_credit: "Crédito utilizado",
  rejected_reason: "Motivo da recusa",
  suspension_reason: "Motivo da suspensão",
  email: "E-mail",
  paid_installments: "Parcelas pagas",
  origin: "Origem do cadastro",
  legal_name: "Razão social",
  cnpj: "CNPJ",
  document_type: "Tipo",
  installment_number: "Parcela",
  reference_date: "Data de referência",
  source: "Fonte",
  confidence: "Confiança",
  correction_reason: "Motivo da correção",
  classification: "Classificação",
  title: "Título",
  required: "Obrigatória",
  movement_type: "Movimento",
  reason: "Motivo",
  changes: "Campos corrigidos",
  is_correction: "Correção",
  evidence_document_id: "Evidência",
};

/** Valores de situação mais comuns, em português. */
const VALUE_LABEL: Record<string, string> = {
  active: "Ativa", ACTIVE: "Ativo", INACTIVE: "Inativo", archived: "Arquivado",
  pending: "Em aberto", paid: "Paga", overdue: "Em atraso", cancelled: "Cancelada", exempt: "Isenta",
  contemplated: "Contemplada", in_use: "Em utilização", transferred: "Transferida", closed: "Encerrada",
  SUSPENDED: "Suspenso", PENDING: "Pendente", APPROVED: "Aprovado", REJECTED: "Recusado", WAIVED: "Dispensado",
  REQUESTED: "Solicitada", DOCUMENTS_PENDING: "Documentação pendente", AWAITING_ADMINISTRATOR: "Aguardando administradora",
  CONFIRMED: "Confirmada", CANCELLED: "Cancelada", INFORMED: "Informada", DOCUMENTED: "Documentada",
  CONFIRMED_BY_ADMINISTRATOR: "Confirmada pela administradora", DIVERGENT: "Com divergência",
  PENDING_DOCUMENTS: "Documentação pendente", UNDER_ANALYSIS: "Em análise", AVAILABLE: "Crédito disponível",
  PARTIALLY_USED: "Parcialmente utilizado", USED: "Utilizado", CLOSED: "Encerrado",
  NEW_ADHESION: "Nova cota", CONTEMPLATED_PURCHASE: "Cota contemplada adquirida", TO_CONFIRM: "A confirmar",
  MIGRATED_FROM_TEXT: "Migrado do cadastro antigo",
};

/** Campos técnicos sem significado para a equipe. */
const HIDDEN = new Set(["storage_path", "content_hash", "household_id", "uploaded_by", "created_by", "tags"]);

/** Campos técnicos que mudam sozinhos e só poluiriam a comparação. */
const IGNORED = new Set(["updated_at", "created_at", "last_access_at", "net_available_credit", "remaining_credit"]);

export type AuditChange = { field: string; label: string; before: string; after: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function formatAuditValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  if (typeof v === "object") return JSON.stringify(v);
  const text = String(v);
  // Código interno de vínculo (cliente, administradora, documento…) não diz nada a quem lê.
  if (UUID.test(text)) return "vinculado";
  return VALUE_LABEL[text] ?? text;
}

/** Campos que mudaram entre o registro anterior e o novo (INSERT/DELETE mostram só um lado). */
export function auditDiff(oldData: Record<string, unknown> | null, newData: Record<string, unknown> | null): AuditChange[] {
  const keys = new Set([...Object.keys(oldData ?? {}), ...Object.keys(newData ?? {})]);
  const out: AuditChange[] = [];
  for (const k of keys) {
    if (IGNORED.has(k) || HIDDEN.has(k) || k === "id" || k === "organization_id") continue;
    const before = oldData ? oldData[k] : undefined;
    const after = newData ? newData[k] : undefined;
    if (oldData && newData && JSON.stringify(before) === JSON.stringify(after)) continue;
    if (!oldData && (after === null || after === undefined)) continue;
    if (!newData && (before === null || before === undefined)) continue;
    out.push({ field: k, label: FIELD_LABEL[k] ?? k, before: formatAuditValue(before), after: formatAuditValue(after) });
  }
  // Campos conhecidos primeiro, na ordem do dicionário.
  const order = Object.keys(FIELD_LABEL);
  return out.sort((a, b) => {
    const ia = order.indexOf(a.field);
    const ib = order.indexOf(b.field);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
}

/** Carta a que o registro de auditoria pertence. */
export function auditContractId(tableName: string, recordId: string | null, oldData: Record<string, unknown> | null, newData: Record<string, unknown> | null): string | null {
  if (tableName === "consortium_contracts") return recordId;
  const d = newData ?? oldData ?? {};
  const v = d.contract_id ?? d.consortium_contract_id;
  return typeof v === "string" ? v : null;
}
