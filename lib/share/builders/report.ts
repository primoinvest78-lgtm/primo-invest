import type { ShareContent, ShareSection } from "@/lib/share/engine";
import type { ReportChart, ReportPayload } from "@/lib/reports/types";
import { formatCurrencyBRL } from "@/lib/utils/format";

function chartValue(chart: ReportChart, value: number): string {
  if (chart.format === "currency") return formatCurrencyBRL(value);
  if (chart.format === "percent") return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
  return value.toLocaleString("pt-BR");
}

/**
 * Conteúdo de compartilhamento de um relatório emitido. Usa o SNAPSHOT
 * gravado (o mesmo que a tela mostra), nunca uma consulta nova.
 * Resumido = indicadores da primeira seção que tiver indicadores.
 * Detalhado = todas as seções: indicadores, tabelas e os dados dos gráficos.
 */
export function buildReportShareContent(input: {
  reportId: string;
  payload: ReportPayload;
  title: string;
}): ShareContent {
  const { payload } = input;
  const firstWithKpis = payload.sections.find((s) => s.kpis && s.kpis.length > 0);
  const highlights = (firstWithKpis?.kpis ?? []).slice(0, 6).map((k) => ({
    label: k.label,
    value: k.sub ? `${k.value} (${k.sub})` : k.value,
  }));

  const sections: ShareSection[] = [];
  for (const section of payload.sections) {
    if (section.kpis?.length) {
      sections.push({
        title: section.title,
        lines: section.kpis.map((k) => ({ label: k.label, value: k.sub ? `${k.value} (${k.sub})` : k.value })),
        note: section.note,
      });
    } else if (section.note) {
      sections.push({ title: section.title, note: section.note });
    }
    for (const table of section.tables ?? []) {
      sections.push({
        title: table.title,
        table: { columns: table.columns, rows: table.rows.map((row) => row.map((cell) => String(cell))) },
        note: table.note,
      });
    }
    for (const chart of section.charts ?? []) {
      if (chart.data.length === 0) continue;
      sections.push({
        title: chart.title,
        table: { columns: ["Item", "Valor"], rows: chart.data.map((p) => [p.label, chartValue(chart, p.value)]) },
      });
    }
  }

  const subtitleParts = [payload.clientName, payload.periodLabel].filter(Boolean);

  return {
    module: "relatorios",
    recordType: "relatorio",
    recordId: input.reportId,
    recordLabel: input.title,
    title: input.title,
    subtitle: subtitleParts.length ? subtitleParts.join(" · ") : payload.subtitle,
    highlights,
    sections,
    generatedAt: payload.generatedAt,
    path: `/relatorios/${input.reportId}`,
  };
}
