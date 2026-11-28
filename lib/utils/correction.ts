/**
 * Detecta, no formulário, se a edição é uma CORREÇÃO (um valor já preenchido muda)
 * — mesma regra das funções do banco update_consortium_contract / update_consortium_bid
 * / update_credit_letter_operation. Testada em lib/supabase/__tests__/correction.test.ts.
 */

type Value = string | number | null | undefined;

function normalize(v: Value): string | number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = v.trim();
  if (t === "") return null;
  const n = Number(t);
  return /^-?\d+(\.\d+)?$/.test(t) && Number.isFinite(n) ? n : t;
}

/** `free`: campos de andamento normal que nunca exigem motivo. */
export function isCorrection(original: Record<string, Value>, current: Record<string, Value>, free: string[] = []): boolean {
  return Object.keys(current).some((k) => {
    if (free.includes(k)) return false;
    const before = normalize(original[k]);
    const after = normalize(current[k]);
    return before !== null && before !== after;
  });
}

export const MIN_CORRECTION_REASON = 10;
