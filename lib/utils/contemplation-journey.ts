/**
 * Jornada da contemplação em 8 etapas (especificação §8) — função pura, testada em
 * lib/supabase/__tests__/contemplation-journey.test.ts.
 *
 * Junta as duas origens possíveis, sem misturá-las:
 *  - o conferência de apuração da Primo Invest (conferência: a Primo Invest não é a administradora);
 *  - a contemplação documentada pela administradora (cota contemplada adquirida).
 * Nunca apresenta resultado manual, estimado ou apenas informado como oficial e
 * nunca promete data de contemplação.
 */

export type JourneyStageKey =
  | "published"
  | "checked"
  | "identified"
  | "homologated"
  | "credit_available"
  | "credit_analysis"
  | "credit_approved"
  | "credit_used";

export const JOURNEY_STAGE_LABEL: Record<JourneyStageKey, string> = {
  published: "Resultado publicado",
  checked: "Resultado conferido",
  identified: "Contemplação identificada",
  homologated: "Contemplação conferida",
  credit_available: "Crédito disponibilizado",
  credit_analysis: "Crédito em análise para utilização",
  credit_approved: "Crédito aprovado para utilização",
  credit_used: "Crédito utilizado",
};

export type StageState = "done" | "current" | "pending";

export type JourneyInput = {
  engine: {
    lotterySource: string | null;
    lotteryVerification: string | null; // PENDING | VERIFIED | INVALID
    contemplationStatus: string; // SELECTED | HOMOLOGATED | CANCELLED | ...
  } | null;
  documented: {
    source: string;
    contemplationStatus: string; // INFORMED | DOCUMENTED | CONFIRMED_BY_ADMINISTRATOR | DIVERGENT
    hasMinutes: boolean;
    hasDeclaration: boolean;
    usageStatus: string; // NOT_STARTED | IN_ANALYSIS | APPROVED | USED
  } | null;
  /** O cadastro do contrato diz "contemplada" (status/data), sem resultado do motor nem documento. */
  contractMarkedContemplated?: boolean;
  creditOperationStatus: string | null; // PENDING_DOCUMENTS | UNDER_ANALYSIS | APPROVED | AVAILABLE | PARTIALLY_USED | USED | CLOSED | CANCELLED
};

export type JourneyResult = {
  stages: { key: JourneyStageKey; label: string; state: StageState }[];
  /** Origem da informação, em palavras do operador. */
  origin: string;
  /** Situação resumida para listas. */
  summary: string;
  /** A carta tem alguma contemplação (identificada ou informada). */
  contemplated: boolean;
  divergent: boolean;
};

const ORDER: JourneyStageKey[] = [
  "published", "checked", "identified", "homologated",
  "credit_available", "credit_analysis", "credit_approved", "credit_used",
];

export function contemplationJourney(input: JourneyInput): JourneyResult {
  const { engine, documented, creditOperationStatus: op, contractMarkedContemplated = false } = input;
  const engineValid = engine && !["CANCELLED", "RETIRED"].includes(engine.contemplationStatus);
  const done = new Set<JourneyStageKey>();

  if (engineValid) {
    if (engine.lotteryVerification && engine.lotteryVerification !== "INVALID") done.add("published");
    if (engine.lotteryVerification === "VERIFIED") done.add("checked");
    done.add("identified");
    if (engine.contemplationStatus === "HOMOLOGATED") done.add("homologated");
  }
  if (documented) {
    if (documented.hasMinutes || ["ASSEMBLY_MINUTES", "ADMINISTRATOR_DECLARATION"].includes(documented.source)) done.add("published");
    if (documented.hasDeclaration || documented.contemplationStatus === "CONFIRMED_BY_ADMINISTRATOR") done.add("checked");
    done.add("identified");
    if (documented.contemplationStatus === "CONFIRMED_BY_ADMINISTRATOR") done.add("homologated");
  }

  // Utilização do crédito: operação de crédito (motor) tem prioridade sobre o status informado.
  const usage = op && op !== "CANCELLED"
    ? op
    : documented?.usageStatus === "USED" ? "USED"
    : documented?.usageStatus === "APPROVED" ? "APPROVED"
    : documented?.usageStatus === "IN_ANALYSIS" ? "UNDER_ANALYSIS"
    : null;
  if (usage) done.add("credit_available");
  if (usage && ["APPROVED", "AVAILABLE", "PARTIALLY_USED", "USED", "CLOSED"].includes(usage)) {
    done.add("credit_analysis");
    done.add("credit_approved");
  }
  if (usage && ["USED", "CLOSED"].includes(usage)) done.add("credit_used");

  const onlyMarked = !engineValid && !documented && contractMarkedContemplated;
  if (onlyMarked) done.add("identified");
  const contemplated = Boolean(engineValid || documented || onlyMarked);
  let currentAssigned = false;
  const stages = ORDER.map((key) => {
    let state: StageState = done.has(key) ? "done" : "pending";
    if (state === "pending" && contemplated && !currentAssigned) {
      state = "current";
      currentAssigned = true;
    }
    return { key, label: JOURNEY_STAGE_LABEL[key], state };
  });

  const divergent = documented?.contemplationStatus === "DIVERGENT";
  const origin = documented
    ? documented.contemplationStatus === "CONFIRMED_BY_ADMINISTRATOR"
      ? "Confirmada pela administradora (documento)"
      : documented.source === "SELLER_INFORMED" && !documented.hasDeclaration
        ? "Informada pelo vendedor — sem comprovação"
        : "Documentada pela administradora"
    : engineValid
      ? `Apuração do motor da Primo Invest (conferência${engine.lotterySource ? ` · ${engine.lotterySource}` : ""}) — não substitui o resultado da administradora`
      : onlyMarked
        ? "Marcada como contemplada no cadastro do contrato — sem resultado do motor nem documento da administradora"
        : "Sem contemplação registrada";

  const current = stages.find((s) => s.state === "current");
  const summary = !contemplated
    ? "Não contemplada"
    : divergent
      ? "Com divergência"
      : current
        ? `Próxima etapa: ${current.label}`
        : "Crédito utilizado";

  return { stages, origin, summary, contemplated, divergent };
}
