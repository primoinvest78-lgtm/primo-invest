import {
  maskSensitiveText,
  SHARE_MODE_LABEL,
  type ShareContent,
  type ShareMode,
} from "@/lib/share/engine";

function formatDateTimeBR(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

const m = maskSensitiveText;

/**
 * Documento A4 do botão Compartilhar (opção PDF). Mesmo conteúdo do
 * texto, sem o corte de linhas: no detalhado, as tabelas saem inteiras.
 * Cores fixas (não seguem o tema da tela) porque é papel.
 */
export function ShareDocument({
  content,
  mode,
  recipientName,
  senderName,
}: {
  content: ShareContent;
  mode: ShareMode;
  recipientName?: string | null;
  senderName?: string | null;
}) {
  const sections = mode === "detalhado" ? content.sections : [];

  return (
    <article className="mx-auto max-w-[800px] bg-white p-8 font-sans text-[13px] leading-relaxed text-[#101b3d]">
      <header className="rounded-xl bg-[#101b3d] px-6 py-5 text-white">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#2ecc9b]">
          Primo Invest · {SHARE_MODE_LABEL[mode]}
        </p>
        <h1 className="mt-2 text-[22px] font-bold leading-tight">{m(content.title)}</h1>
        {content.subtitle ? <p className="mt-1 text-white/80">{m(content.subtitle)}</p> : null}
        <p className="mt-3 text-[11px] text-white/70">
          Posição de {formatDateTimeBR(content.generatedAt)}
          {recipientName ? ` · Para: ${m(recipientName)}` : ""}
        </p>
      </header>

      {content.highlights.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-success">
            {mode === "resumido" ? "Resumo" : "Destaques"}
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {content.highlights.map((h) => (
              <div key={h.label} className="rounded-lg border border-border px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{h.label}</p>
                <p className="mt-0.5 text-[15px] font-bold tabular-nums">{m(h.value)}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {sections.map((section, i) => {
        const hasBody = (section.lines?.length ?? 0) > 0 || section.table || section.note;
        if (!hasBody) return null;
        return (
          <section key={`${section.title}-${i}`} className="mt-6">
            <h2 className="border-b border-border pb-1 text-[13px] font-bold">{section.title}</h2>
            {section.lines?.length ? (
              <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                {section.lines.map((l) => (
                  <div key={l.label} className="flex justify-between gap-3 border-b border-dashed border-border py-1">
                    <dt className="text-muted-foreground">{l.label}</dt>
                    <dd className="text-right font-semibold tabular-nums">{m(l.value)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {section.table ? (
              section.table.rows.length === 0 ? (
                <p className="mt-2 text-muted-foreground">Nenhum registro.</p>
              ) : (
                <table className="mt-2 w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-muted">
                      {section.table.columns.map((c) => (
                        <th key={c} className="px-2 py-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {section.table.rows.map((row, r) => (
                      <tr key={r} className="border-b border-border">
                        {row.map((cell, c) => (
                          <td key={c} className="px-2 py-1.5 tabular-nums">
                            {m(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : null}
            {section.note ? <p className="mt-2 text-[12px] text-muted-foreground">{m(section.note)}</p> : null}
          </section>
        );
      })}

      <footer className="mt-8 border-t border-border pt-3 text-[11px] text-muted-foreground">
        Documento gerado pela Primo Invest{senderName ? ` por ${m(senderName)}` : ""} em{" "}
        {formatDateTimeBR(new Date().toISOString())}. Uso restrito ao destinatário. Documentos pessoais aparecem
        mascarados.
      </footer>
    </article>
  );
}
