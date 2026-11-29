"use client";

import { ClipboardCheck, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { createRiskEvaluation } from "@/lib/actions/client-risk";
import { computeSuitability, missingAnswers, SUITABILITY_QUESTIONS, type SuitabilityAnswers } from "@/lib/utils/suitability";

/** Questionário de suitability: responde, vê o perfil calculado e registra. */
export function RiskEvaluationDialog({ clientId, label = "Nova avaliação de perfil" }: { clientId: string; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<SuitabilityAnswers>({});
  const [validMonths, setValidMonths] = useState(24);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const missing = missingAnswers(answers);
  const result = missing.length === 0 ? computeSuitability(answers) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (missing.length) return setError(`Faltam ${missing.length} resposta(s).`);
    setSaving(true);
    const r = await createRiskEvaluation({ clientId, answers, validMonths, notes });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    setAnswers({});
    setNotes("");
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger render={<Button className="h-10 gap-2 rounded-xl px-4 font-bold shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
        <ClipboardCheck className="h-4 w-4" /> {label}
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Avaliação de perfil de risco (suitability)</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">
            Responda com o cliente. O perfil é calculado pelas respostas. A avaliação anterior continua no histórico.
          </p>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <ol className="space-y-4">
            {SUITABILITY_QUESTIONS.map((q, qi) => (
              <li key={q.id} className="rounded-xl border border-border p-3">
                <p className="text-sm font-semibold text-foreground">{qi + 1}. {q.text}</p>
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {q.options.map((opt, oi) => (
                    <label
                      key={opt}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                        answers[q.id] === oi ? "border-primary bg-primary/10 font-semibold text-foreground" : "border-border text-card-beige-muted-foreground hover:border-primary/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`suit-${q.id}`}
                        className="mt-0.5 accent-[var(--primary)]"
                        checked={answers[q.id] === oi}
                        onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                      />
                      {opt}
                    </label>
                  ))}
                </div>
              </li>
            ))}
          </ol>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Validade da avaliação</p>
              <div className="flex gap-1.5">
                {[6, 12, 24].map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={validMonths === m}
                    onClick={() => setValidMonths(m)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${validMonths === m ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/50"}`}
                  >
                    {m} meses
                  </button>
                ))}
              </div>
            </div>
            <div className={`rounded-xl border p-3 ${result ? "border-primary/50 bg-primary/10" : "border-dashed border-border"}`} role="status">
              {result ? (
                <>
                  <p className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Resultado</p>
                  <p className="text-h2 font-bold text-foreground">{result.profile}</p>
                  <p className="text-xs text-card-beige-muted-foreground">Nota {result.score} de 100 · {result.horizon}</p>
                </>
              ) : (
                <p className="text-xs text-card-beige-muted-foreground">O resultado aparece quando todas as {SUITABILITY_QUESTIONS.length} perguntas forem respondidas (faltam {missing.length}).</p>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Observações</p>
            <Textarea id="suit-obs" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} placeholder="Opcional" />
          </div>
          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving || !result}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Registrar avaliação</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
