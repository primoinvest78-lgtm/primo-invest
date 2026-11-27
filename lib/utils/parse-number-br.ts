/**
 * Lê um número digitado em português ou no formato do sistema.
 *   "1.234,56" → 1234.56   "1234,56" → 1234.56   "1234.56" → 1234.56
 *   "1.234.567" → 1234567  "R$ 2.500" → 2500     ""        → null
 * Retorna NaN quando não dá para ler (a ação recusa com mensagem clara).
 */
export function parseNumberBR(input: string): number | null {
  let s = input.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (!s) return null;
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    const dots = (s.match(/\./g) ?? []).length;
    // Um único ponto seguido de 1–2 dígitos é decimal; o resto é separador de milhar.
    if (dots > 1 || (dots === 1 && !/\.\d{1,2}$/.test(s))) s = s.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}
