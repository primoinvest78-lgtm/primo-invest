/**
 * Data de "hoje" (AAAA-MM-DD) no horário de Brasília.
 *
 * `new Date().toISOString().slice(0, 10)` dá a data em UTC: entre 21h e
 * meia-noite (horário de Brasília) ela já é o dia seguinte — parcela paga
 * hoje ficava registrada como amanhã, validade vencia um dia antes, etc.
 * Vale no servidor (Vercel roda em UTC) e no navegador.
 */
export function todayInBrasilia(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

const DAY_MS = 86_400_000;

/**
 * Quantos dias de calendário (Brasília) faltam para `value`: 0 = hoje,
 * 1 = amanhã, -1 = ontem. Aceita "AAAA-MM-DD" ou data/hora ISO.
 *
 * Antes, `new Date("AAAA-MM-DD")` (meia-noite UTC = 21h do dia anterior
 * em Brasília) era comparado com a hora atual: parcela que vence hoje
 * aparecia "atrasada" o dia todo e documento que vence hoje virava
 * "vencido" já pela manhã.
 */
export function calendarDaysFromToday(value: string, now: Date = new Date()): number {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayInBrasilia(new Date(value));
  const target = Date.parse(`${day}T00:00:00Z`);
  const today = Date.parse(`${todayInBrasilia(now)}T00:00:00Z`);
  return Math.round((target - today) / DAY_MS);
}
