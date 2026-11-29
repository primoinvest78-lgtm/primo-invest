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
 * Papel da Primo Invest na operação — configurável por operação. "A confirmar" é o
 * padrão: o sistema não presume o enquadramento jurídico/comercial e nunca
 * apresenta a Primo Invest como administradora.
 */
export const PRIMO_ROLE_LABEL: Record<string, string> = {
  TO_CONFIRM: "A confirmar",
  COMMERCIAL_REPRESENTATION: "Representação comercial",
  ADVISORY: "Assessoria",
  INTERMEDIATION: "Intermediação",
  OTHER: "Outro",
};

/**
 * O que pode ser ESCOLHIDO hoje (28/11/2026). A Primo Invest é uma
 * instituição própria, sem parceria com ninguém: "Parceiro" e "Corretor"
 * (origem) e "Representação comercial"/"Assessoria"/"Intermediação"
 * (papel) supõem vínculo com terceiros e saem das escolhas novas. Os
 * rótulos acima continuam para exibir registros antigos. As opções de
 * papel serão definidas com a orientação jurídica — até lá, "A confirmar".
 */
export const SELECTABLE_ORIGIN_CHANNELS = ["DIRECT", "REFERRAL", "TRANSFER", "OTHER"] as const;
export const SELECTABLE_PRIMO_ROLES = ["TO_CONFIRM", "OTHER"] as const;

/** Opções para um campo de escolha; mantém o valor antigo do registro, se houver. */
export function choiceOptions(
  labels: Record<string, string>,
  selectable: readonly string[],
  current?: string | null,
): [string, string][] {
  const keys = current && !selectable.includes(current) && labels[current] ? [...selectable, current] : [...selectable];
  return keys.map((k) => [k, labels[k] ?? k]);
}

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

/* ── Fase 3 · Nova Operação ─────────────────────────────────────────────── */

/** Tipos de consórcio da especificação (texto gravado em consortium_type). */
export const CONSORTIUM_TYPE_OPTIONS = [
  "Imóveis",
  "Automóveis",
  "Motocicletas",
  "Veículos pesados",
  "Serviços",
  "Outros",
] as const;

/** Na Nova Operação só existem as duas modalidades principais. */
export const NEW_OPERATION_TYPES = ["NEW_ADHESION", "CONTEMPLATED_PURCHASE"] as const;

export const CONTEMPLATION_METHOD_LABEL: Record<string, string> = {
  DRAW: "Sorteio",
  BID: "Lance",
};

export const CONTEMPLATION_SOURCE_LABEL: Record<string, string> = {
  ADMINISTRATOR_DECLARATION: "Declaração da administradora",
  ASSEMBLY_MINUTES: "Ata da assembleia",
  ADMINISTRATOR_STATEMENT: "Extrato da administradora",
  SELLER_INFORMED: "Informado pelo vendedor da cota",
  OTHER: "Outra fonte",
};

export const CONTEMPLATION_STATUS_LABEL: Record<string, string> = {
  INFORMED: "Informada (sem comprovação)",
  DOCUMENTED: "Documentada",
  CONFIRMED_BY_ADMINISTRATOR: "Confirmada pela administradora",
  DIVERGENT: "Com divergência",
};

export const TRANSFER_STATUS_LABEL: Record<string, string> = {
  NOT_APPLICABLE: "Não se aplica",
  PENDING: "Pendente",
  REQUESTED: "Solicitada",
  AWAITING_ADMINISTRATOR: "Aguardando administradora",
  CONFIRMED: "Confirmada",
  REJECTED: "Recusada",
};

export const USAGE_STATUS_LABEL: Record<string, string> = {
  NOT_STARTED: "Não iniciada",
  IN_ANALYSIS: "Em análise",
  APPROVED: "Aprovada",
  USED: "Utilizado",
};

/** Situação objetiva da validação da cota contemplada adquirida (especificação §5). */
export const VERIFICATION_STATUS_LABEL: Record<string, string> = {
  INCOMPLETE_DOCUMENTATION: "Documentação incompleta",
  IN_VALIDATION: "Em validação",
  AWAITING_ADMINISTRATOR: "Aguardando administradora",
  TRANSFER_CONFIRMED: "Transferência confirmada",
  DIVERGENT: "Operação com divergência",
};

export const VERIFICATION_STATUS_CLASS: Record<string, string> = {
  INCOMPLETE_DOCUMENTATION: "border-warning/40 bg-warning/10 text-foreground",
  IN_VALIDATION: "border-info/40 bg-info/10 text-foreground",
  AWAITING_ADMINISTRATOR: "border-info/40 bg-info/10 text-foreground",
  TRANSFER_CONFIRMED: "border-success/35 bg-success/10 text-success",
  DIVERGENT: "border-destructive/40 bg-destructive/10 text-foreground",
};
