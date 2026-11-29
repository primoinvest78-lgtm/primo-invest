import { AlertTriangle } from "lucide-react";

import { RiskEvaluationDialog } from "@/components/clients/risk-evaluation-dialog";
import { Badge } from "@/components/ui/badge";
import type { ClientProfile } from "@/lib/data/clients";
import { formatDate } from "@/lib/utils/format";
import { todayInBrasilia } from "@/lib/utils/date-br";

/** Respostas gravadas pelo questionário (avaliações antigas não têm). */
function answersOf(data: unknown): { question: string; answer: string }[] {
  if (!data || typeof data !== "object" || !Array.isArray((data as { answers?: unknown }).answers)) return [];
  return ((data as { answers: { question?: unknown; answer?: unknown }[] }).answers)
    .filter((a) => typeof a.question === "string" && typeof a.answer === "string")
    .map((a) => ({ question: a.question as string, answer: a.answer as string }));
}

export function RiskProfileTab({ client, canEdit = true }: { client: ClientProfile; canEdit?: boolean }) {
  // Mais recente primeiro; no mesmo dia, desempata pela hora do registro.
  const sorted = [...client.client_risk_profiles].sort(
    (a, b) => b.valid_from.localeCompare(a.valid_from) || b.created_at.localeCompare(a.created_at),
  );
  const current = sorted[0];
  const history = sorted.slice(1);
  const today = todayInBrasilia();
  const isExpired = current?.valid_until ? current.valid_until < today : false;

  if (!current) {
    return (
      <div className="card-premium flex flex-col items-center gap-3 rounded-2xl p-8 text-center">
        <p className="text-body-sm text-card-beige-muted-foreground">
          Nenhuma avaliação de suitability registrada para este cliente ainda.
        </p>
        {canEdit ? <RiskEvaluationDialog clientId={client.id} label="Fazer a primeira avaliação" /> : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-sm text-card-beige-muted-foreground">
          {isExpired ? "A avaliação vigente venceu — registre uma nova." : "Para atualizar o perfil, registre uma nova avaliação; a atual vai para o histórico."}
        </p>
        {canEdit ? <RiskEvaluationDialog clientId={client.id} label={isExpired ? "Reavaliar perfil" : "Nova avaliação de perfil"} /> : null}
      </div>
      <div
        className={[
          "rounded-2xl border p-5 md:p-6",
          isExpired ? "border-destructive/40 bg-destructive/5" : "card-premium",
        ].join(" ")}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">
              Perfil vigente
            </p>
            <h3 className="mt-1 text-h2 font-bold text-foreground">{current.risk_tolerance}</h3>
          </div>
          <Badge variant={isExpired ? "destructive" : "default"}>
            {isExpired ? "Vencido" : "Vigente"}
          </Badge>
        </div>

        {isExpired ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Avaliação vencida em {formatDate(current.valid_until)}. É necessário reavaliar o
              perfil de suitability deste cliente antes de novas recomendações de investimento.
            </span>
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Objetivo</p>
            <p className="mt-1 text-sm font-medium text-foreground">
              {current.investment_objective}
            </p>
          </div>
          <div>
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Horizonte</p>
            <p className="mt-1 text-sm font-medium text-foreground">
              {current.investment_horizon}
            </p>
          </div>
          <div>
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Score</p>
            <p className="mt-1 text-sm font-medium text-foreground">{current.score ?? "—"}</p>
          </div>
        </div>

        {answersOf(current.questionnaire_data).length > 0 ? (
          <details className="mt-4 rounded-xl border border-border px-3.5 py-2">
            <summary className="cursor-pointer text-sm font-semibold text-foreground">Respostas do questionário</summary>
            <ol className="mt-2 space-y-1.5 text-xs">
              {answersOf(current.questionnaire_data).map((a, i) => (
                <li key={i}>
                  <span className="text-card-beige-muted-foreground">{i + 1}. {a.question}</span>
                  <span className="block font-semibold text-foreground">{a.answer}</span>
                </li>
              ))}
            </ol>
          </details>
        ) : null}

        <p className="mt-4 text-xs font-medium text-card-beige-muted-foreground">
          Válido de {formatDate(current.valid_from)}
          {current.valid_until ? ` até ${formatDate(current.valid_until)}` : " (sem prazo definido)"}
        </p>
      </div>

      <div className="card-premium rounded-2xl p-5 md:p-6">
        <h3 className="mb-4 text-h2 font-bold text-foreground">Histórico de avaliações</h3>
        {history.length === 0 ? (
          <p className="text-body-sm text-card-beige-muted-foreground">
            Esta é a primeira avaliação registrada — sem histórico anterior.
          </p>
        ) : (
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/60 px-3.5 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-foreground">{item.risk_tolerance}</p>
                  <p className="text-xs font-medium text-card-beige-muted-foreground">
                    {item.investment_objective} · {item.investment_horizon}
                  </p>
                </div>
                <p className="text-xs font-medium text-card-beige-muted-foreground">
                  {formatDate(item.valid_from)}
                  {item.valid_until ? ` – ${formatDate(item.valid_until)}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
