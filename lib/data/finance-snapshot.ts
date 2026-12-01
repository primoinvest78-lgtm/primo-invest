import { getFinanceClosures, getFinanceData } from "@/lib/data/finance";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { buildFinancialSnapshot, type FinancialSnapshot } from "@/lib/utils/finance-snapshot";
import { addDays, addMonths, monthKey } from "@/lib/utils/finance";

/**
 * Lê tudo do banco (com as regras de acesso de quem pede) e monta o
 * retrato financeiro. Período padrão: do 1º dia de 11 meses atrás até hoje
 * (12 meses). Datas inválidas voltam ao padrão.
 */
export function snapshotPeriod(de?: string | null, ate?: string | null, today = todayInBrasilia()): { from: string; to: string } {
  const ok = (v?: string | null): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)));
  const defFrom = addMonths(`${monthKey(today)}-01`, -11);
  let from = ok(de) ? de : defFrom;
  let to = ok(ate) ? ate : today;
  if (from > to) [from, to] = [to, from];
  // No máximo 36 meses, como as outras telas.
  const limit = addMonths(to, -36);
  if (from < limit) from = addDays(limit, 1);
  return { from, to };
}

export async function getFinancialSnapshot(organizationId: string, de?: string | null, ate?: string | null): Promise<FinancialSnapshot> {
  const today = todayInBrasilia();
  const { from, to } = snapshotPeriod(de, ate, today);
  const [data, closures] = await Promise.all([getFinanceData(organizationId), getFinanceClosures(organizationId)]);
  return buildFinancialSnapshot({ ...data, closures, from, to, today });
}
