/**
 * Questionário de suitability (perfil de risco) da Primo Invest — v1.
 * 8 perguntas, cada resposta vale de 0 a 3 pontos; a nota vai de 0 a 100.
 * Perfil: Conservador (< 35) · Moderado (35 a 64) · Arrojado (>= 65).
 *
 * É o questionário interno da casa: as exigências regulatórias (CVM) e a
 * validade adotada devem ser conferidas pelo compliance/jurídico.
 */

export const SUITABILITY_VERSION = 1;

export type SuitabilityQuestion = { id: string; text: string; options: string[] };

export const SUITABILITY_QUESTIONS: SuitabilityQuestion[] = [
  {
    id: "objetivo",
    text: "Qual é o principal objetivo com os investimentos?",
    options: ["Preservar o capital", "Gerar renda com segurança", "Crescer o patrimônio de forma equilibrada", "Crescer o patrimônio de forma agressiva"],
  },
  {
    id: "horizonte",
    text: "Por quanto tempo pretende manter o dinheiro investido?",
    options: ["Até 1 ano", "De 1 a 3 anos", "De 3 a 5 anos", "Mais de 5 anos"],
  },
  {
    id: "queda",
    text: "Se os investimentos caíssem 10% em um mês, o que faria?",
    options: ["Venderia tudo", "Venderia uma parte", "Manteria tudo", "Aproveitaria para investir mais"],
  },
  {
    id: "experiencia",
    text: "Com quais investimentos já tem experiência?",
    options: ["Nenhum", "Poupança e renda fixa simples", "Fundos e renda fixa variada", "Ações, multimercados ou derivativos"],
  },
  {
    id: "parcela",
    text: "Quanto do patrimônio total este dinheiro representa?",
    options: ["Mais de 75%", "De 50% a 75%", "De 25% a 50%", "Menos de 25%"],
  },
  {
    id: "liquidez",
    text: "Quando pode precisar deste dinheiro?",
    options: ["A qualquer momento", "Dentro de 1 ano", "Em 2 a 3 anos", "Não pretende usar"],
  },
  {
    id: "renda",
    text: "Como estão a renda e a reserva de emergência?",
    options: ["Renda instável e sem reserva", "Renda estável e sem reserva", "Renda estável e reserva de até 6 meses", "Renda estável e reserva acima de 6 meses"],
  },
  {
    id: "conhecimento",
    text: "Como avalia o próprio conhecimento sobre o mercado financeiro?",
    options: ["Nenhum", "Básico", "Intermediário", "Avançado"],
  },
];

export type SuitabilityAnswers = Record<string, number>;
export type SuitabilityProfile = "Conservador" | "Moderado" | "Arrojado";

export type SuitabilityResult = {
  score: number;
  profile: SuitabilityProfile;
  objective: string;
  horizon: string;
};

const HORIZON = ["Curto prazo", "Médio prazo", "Médio prazo", "Longo prazo"];

/** Perguntas sem resposta válida (índice 0 a 3). */
export function missingAnswers(answers: SuitabilityAnswers): string[] {
  return SUITABILITY_QUESTIONS.filter((q) => {
    const a = answers[q.id];
    return !Number.isInteger(a) || a < 0 || a >= q.options.length;
  }).map((q) => q.id);
}

export function profileFor(score: number): SuitabilityProfile {
  if (score < 35) return "Conservador";
  if (score < 65) return "Moderado";
  return "Arrojado";
}

export function computeSuitability(answers: SuitabilityAnswers): SuitabilityResult {
  if (missingAnswers(answers).length) throw new Error("Responda todas as perguntas.");
  const max = SUITABILITY_QUESTIONS.reduce((s, q) => s + (q.options.length - 1), 0);
  const total = SUITABILITY_QUESTIONS.reduce((s, q) => s + answers[q.id], 0);
  const score = Math.round((total / max) * 100);
  const objective = SUITABILITY_QUESTIONS[0].options[answers.objetivo];
  return { score, profile: profileFor(score), objective, horizon: HORIZON[answers.horizonte] };
}

/** Data de validade: mesma data, N meses depois (31/01 + 1 mês = último dia de fevereiro). */
export function validUntil(from: string, months: number): string {
  const [y, m, d] = from.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
