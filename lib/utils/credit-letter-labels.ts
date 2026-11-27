/**
 * Vocabulário do módulo Cartas de Crédito (valores gravados no banco → texto da tela).
 * Os códigos espelham as restrições das migrações 20261127020000.
 */

export const OPERATION_TYPE_LABEL: Record<string, string> = {
  NEW_ADHESION: "Nova cota (adesão)",
  CONTEMPLATED_PURCHASE: "Cota contemplada adquirida",
  TRANSFER_IN: "Cota recebida por transferência",
};

export const ORIGIN_CHANNEL_LABEL: Record<string, string> = {
  DIRECT: "Venda direta",
  REFERRAL: "Indicação",
  PARTNER: "Parceiro",
  BROKER: "Corretor",
  TRANSFER: "Transferência",
  OTHER: "Outra origem",
};

/**
 * Papel do PRIMO na operação — configurável por operação. "A confirmar" é o
 * padrão: o sistema não presume o enquadramento jurídico/comercial e nunca
 * apresenta o PRIMO como administradora.
 */
export const PRIMO_ROLE_LABEL: Record<string, string> = {
  TO_CONFIRM: "A confirmar",
  COMMERCIAL_REPRESENTATION: "Representação comercial",
  ADVISORY: "Assessoria",
  INTERMEDIATION: "Intermediação",
  OTHER: "Outro",
};

export const STATEMENT_SOURCE_LABEL: Record<string, string> = {
  ADMINISTRATOR_STATEMENT: "Extrato da administradora",
  ADMINISTRATOR_PORTAL: "Portal da administradora",
  ADMINISTRATOR_DECLARATION: "Declaração da administradora",
  CLIENT_INFORMED: "Informado pelo cliente",
  INTERNAL_CALCULATION: "Cálculo interno",
  OTHER: "Outra fonte",
};

export const STATEMENT_CONFIDENCE_LABEL: Record<string, string> = {
  CONFIRMED: "Confirmado",
  ESTIMATED: "Estimado",
  PENDING: "Pendente de confirmação",
};

export const STATEMENT_CONFIDENCE_CLASS: Record<string, string> = {
  CONFIRMED: "border-success/35 bg-success/10 text-success",
  ESTIMATED: "border-warning/40 bg-warning/10 text-foreground",
  PENDING: "border-black/15 bg-black/5 text-card-beige-muted-foreground",
};

export const CONTEMPLATED_STATUSES = new Set(["contemplated", "in_use"]);
/** Situações que não contam como carta vigente na carteira. */
export const NOT_CURRENT_STATUSES = new Set(["transferred", "cancelled"]);

/** Extrato com mais de 60 dias deixa o dado financeiro "desatualizado". */
export const STALE_STATEMENT_DAYS = 60;

export function labelOf(map: Record<string, string>, value: string | null | undefined, empty = "Não informado"): string {
  if (!value) return empty;
  return map[value] ?? value;
}
