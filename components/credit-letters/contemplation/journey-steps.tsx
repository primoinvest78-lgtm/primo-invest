import { CheckCircle2, Circle, CircleDot } from "lucide-react";

import type { JourneyResult } from "@/lib/utils/contemplation-journey";

/** As 8 etapas da contemplação à utilização do crédito (especificação §8). */
export function JourneySteps({ journey, compact = false }: { journey: JourneyResult; compact?: boolean }) {
  return (
    <ol className={`grid gap-2 ${compact ? "grid-cols-4 sm:grid-cols-8" : "sm:grid-cols-2 lg:grid-cols-4"}`} aria-label="Etapas da contemplação">
      {journey.stages.map((s, i) => (
        <li
          key={s.key}
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            s.state === "done"
              ? "border-success/35 bg-success/10"
              : s.state === "current"
                ? "border-primary bg-primary/10"
                : "border-black/10 bg-black/5"
          }`}
          title={compact ? s.label : undefined}
        >
          {s.state === "done" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          ) : s.state === "current" ? (
            <CircleDot className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          ) : (
            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-card-beige-muted-foreground" />
          )}
          {compact ? (
            <span className="tabular-nums text-card-beige-muted-foreground">{i + 1}</span>
          ) : (
            <span className="min-w-0">
              <span className="block font-semibold text-foreground">{i + 1}. {s.label}</span>
              <span className="block text-card-beige-muted-foreground">
                {s.state === "done" ? "Concluída" : s.state === "current" ? "Etapa atual" : "Ainda não"}
              </span>
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
