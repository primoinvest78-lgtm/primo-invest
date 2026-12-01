import { AlertCircle, Clock3, FileCheck2, FileX2 } from "lucide-react";

import { PortalUpload } from "@/components/client-portal/portal-upload";
import type { PortalRequest, PortalSubmission } from "@/lib/data/client-portal";
import { formatDate } from "@/lib/utils/format";

const SUB_LABEL: Record<PortalSubmission["status"], string> = { pending: "Em conferência", accepted: "Aceito", rejected: "Recusado" };

/** Pendências de documentos e envios do cliente (Etapa 7b). */
export function PortalRequests({
  prefix,
  requests,
  submissions,
  contractId = null,
  today,
}: {
  prefix: string | null;
  requests: PortalRequest[];
  submissions: PortalSubmission[];
  contractId?: string | null;
  today: string;
}) {
  const pendingByRequest = new Set(submissions.filter((s) => s.status === "pending" && s.requestId).map((s) => s.requestId));
  const open = requests.filter((r) => !pendingByRequest.has(r.id));

  return (
    <section className="card-premium space-y-4 rounded-2xl p-5" aria-labelledby="pendencias-titulo">
      <div>
        <h2 id="pendencias-titulo" className="text-h2 font-bold text-foreground">Pendências e envio de documentos</h2>
        <p className="text-xs text-card-beige-muted-foreground">
          Envie por aqui o que a equipe pediu. Cada envio é conferido antes de entrar no seu cadastro.
        </p>
      </div>

      {open.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2 text-sm font-semibold text-success">
          <FileCheck2 className="h-4 w-4" /> Nenhum documento pendente no momento.
        </p>
      ) : (
        <ul className="space-y-3">
          {open.map((r) => {
            const late = r.dueDate && r.dueDate < today;
            return (
              <li key={r.id} className="rounded-xl border border-black/10 bg-black/5 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground">{r.title}</p>
                    {r.description ? <p className="text-xs text-card-beige-muted-foreground">{r.description}</p> : null}
                    <p className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${late ? "text-destructive" : "text-card-beige-muted-foreground"}`}>
                      {r.status === "reprovado" ? <AlertCircle className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
                      {r.status === "reprovado" ? "O envio anterior foi recusado — envie de novo" : "Aguardando seu envio"}
                      {r.dueDate ? ` · prazo ${formatDate(r.dueDate)}` : ""}
                    </p>
                  </div>
                </div>
                {prefix ? (
                  <div className="mt-3">
                    <PortalUpload prefix={prefix} requestId={r.id} contractId={contractId} defaultTitle={r.title} label="Enviar este documento" />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {prefix ? (
        <div className="border-t border-black/10 pt-4">
          <p className="mb-2 text-sm font-bold text-foreground">Enviar outro documento</p>
          <PortalUpload prefix={prefix} contractId={contractId} askTitle label="Escolher arquivo e enviar" />
        </div>
      ) : null}

      {submissions.length ? (
        <div className="border-t border-black/10 pt-4">
          <p className="mb-2 text-sm font-bold text-foreground">Meus envios</p>
          <ul className="space-y-2">
            {submissions.slice(0, 10).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 px-3 py-2">
                <span className="min-w-0">
                  <span className="block line-clamp-2 break-words text-sm font-semibold text-foreground">{s.title}</span>
                  <span className="block text-[11px] text-card-beige-muted-foreground">
                    {s.fileName} · {formatDate(s.createdAt)}
                  </span>
                  {s.status === "rejected" && s.reviewNote ? (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-destructive">
                      <FileX2 className="h-3.5 w-3.5" /> Motivo: {s.reviewNote}
                    </span>
                  ) : null}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    s.status === "accepted" ? "bg-success text-white" : s.status === "rejected" ? "bg-destructive text-white" : "bg-secondary text-secondary-foreground"
                  }`}
                >
                  {SUB_LABEL[s.status]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
