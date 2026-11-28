/**
 * Documentos da carta de crédito: tipos, checklist por tipo de operação e situação
 * da documentação. Funções puras (testadas em
 * lib/supabase/__tests__/credit-letter-documents.test.ts).
 */

export const CREDIT_LETTER_DOC_TYPE_LABEL: Record<string, string> = {
  CONTRACT: "Contrato",
  REGULATION: "Regulamento",
  STATEMENT: "Extrato da cota",
  ASSEMBLY_MINUTES: "Ata da assembleia",
  ADMINISTRATOR_DECLARATION: "Declaração da administradora",
  PAYMENT_RECEIPT: "Comprovante de pagamento",
  BALANCE_STATEMENT: "Demonstrativo do saldo devedor",
  USAGE_CONDITIONS: "Condições de utilização do crédito",
  GUARANTEE: "Garantias exigidas",
  TRANSFER_DOCUMENTS: "Documentação da transferência",
  TRANSFER_APPROVAL: "Aprovação da transferência pela administradora",
  COMMUNICATION: "Comunicado",
  OTHER: "Outro",
};

/** Tipos que, depois de enviados, não podem ser apagados (só arquivados). */
export const PROTECTED_DOC_TYPES = new Set(["CONTRACT", "ASSEMBLY_MINUTES", "ADMINISTRATOR_DECLARATION", "TRANSFER_APPROVAL"]);

export type ChecklistItem = { type: string; label: string; required: boolean; present: boolean };

/**
 * Documentos exigidos para validar a operação (especificação §5). Cartas antigas,
 * sem tipo de operação, exigem só o contrato. Pagamentos e transferência são
 * "conforme o caso": aparecem na lista, mas não travam a situação.
 */
export function documentChecklist(operationType: string | null, presentTypes: string[]): ChecklistItem[] {
  const present = new Set(presentTypes);
  const items: [string, boolean][] =
    operationType === "CONTEMPLATED_PURCHASE"
      ? [
          ["ASSEMBLY_MINUTES", true],
          ["ADMINISTRATOR_DECLARATION", true],
          ["STATEMENT", true],
          ["CONTRACT", true],
          ["REGULATION", true],
          ["BALANCE_STATEMENT", true],
          ["USAGE_CONDITIONS", true],
          ["PAYMENT_RECEIPT", false],
          ["GUARANTEE", false],
          ["TRANSFER_DOCUMENTS", false],
          ["TRANSFER_APPROVAL", false],
        ]
      : operationType === "NEW_ADHESION"
        ? [["CONTRACT", true], ["REGULATION", true], ["STATEMENT", false], ["PAYMENT_RECEIPT", false]]
        : [["CONTRACT", true], ["REGULATION", false], ["STATEMENT", false]];
  return items.map(([type, required]) => ({
    type,
    label: CREDIT_LETTER_DOC_TYPE_LABEL[type],
    required,
    present: present.has(type),
  }));
}

export function documentationIncomplete(operationType: string | null, presentTypes: string[]): boolean {
  return documentChecklist(operationType, presentTypes).some((i) => i.required && !i.present);
}

export const TRANSFER_STATUS_FLOW_LABEL: Record<string, string> = {
  REQUESTED: "Solicitada",
  DOCUMENTS_PENDING: "Documentação pendente",
  AWAITING_ADMINISTRATOR: "Aguardando administradora",
  CONFIRMED: "Confirmada",
  REJECTED: "Recusada",
  CANCELLED: "Cancelada",
};

export const OPEN_TRANSFER_STATUSES = new Set(["REQUESTED", "DOCUMENTS_PENDING", "AWAITING_ADMINISTRATOR"]);

/** Situações em que a operação está encerrada. */
export const CLOSED_CONTRACT_STATUSES = new Set(["settled", "completed", "closed"]);
