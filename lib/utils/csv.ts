/**
 * Planilhas CSV no formato que o Excel em português abre direto:
 * separador ";", decimal com vírgula, datas DD/MM/AAAA, texto entre aspas
 * quando precisa. Usado nas exportações do Financeiro (Etapa 4b) para o
 * contador. O BOM (﻿) vai no download para os acentos saírem certos.
 */

export type CsvCell = string | number | null | undefined;

export function csvNumber(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2).replace(".", ",");
}

/** "AAAA-MM-DD" → "DD/MM/AAAA" (vazio continua vazio). */
export function csvDate(date: string | null | undefined): string {
  if (!date) return "";
  const [y, m, d] = date.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function cell(v: CsvCell): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? csvNumber(v) : v;
  return /[";\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: CsvCell[][]): string {
  return rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

/** Baixa o CSV no navegador (só chamar no cliente). */
export function downloadCsv(filename: string, rows: CsvCell[][]): void {
  const blob = new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
