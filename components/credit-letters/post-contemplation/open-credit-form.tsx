"use client";

import { PlayCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { openCreditLetterCredit } from "@/lib/actions/credit-letters";
import { reportActionError } from "@/lib/utils/action-error";
import { parseNumberBR } from "@/lib/utils/parse-number-br";

/** Abre o acompanhamento do crédito de uma contemplação confirmada pela administradora. */
export function OpenCreditForm({ contemplationId, contractId, canEdit }: { contemplationId: string; contractId: string; canEdit: boolean }) {
  const router = useRouter();
  const [updated, setUpdated] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canEdit) return <p className="text-xs text-card-beige-muted-foreground">Seu perfil é somente leitura.</p>;

  async function submit() {
    setError(null);
    const value = updated.trim() ? parseNumberBR(updated) : null;
    if (updated.trim() && value === null) {
      setError("Crédito atualizado inválido.");
      return;
    }
    setBusy(true);
    try {
      const r = await openCreditLetterCredit(contemplationId, contractId, value, notes);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      router.push(`/cartas-de-credito/pos-contemplacao/${r.id}`);
    } catch (e) {
      reportActionError(e, "Não foi possível abrir o acompanhamento do crédito.");
    } finally {
      setBusy(false);
    }
  }

  const id = `open-${contemplationId}`;
  return (
    <div className="grid gap-2 sm:grid-cols-[180px_1fr_auto] sm:items-end">
      <div className="space-y-1">
        <label htmlFor={`${id}-u`} className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Crédito atualizado (opcional)</label>
        <Input id={`${id}-u`} inputMode="decimal" placeholder="Usa o da contemplação" value={updated} onChange={(e) => setUpdated(e.target.value)} />
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-n`} className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Observação</label>
        <Input id={`${id}-n`} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={submit}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-card transition-transform hover:-translate-y-0.5 disabled:opacity-50"
      >
        <PlayCircle className="h-4 w-4" /> Abrir acompanhamento do crédito
      </button>
      {error ? <p className="text-xs text-destructive sm:col-span-3" role="alert">{error}</p> : null}
    </div>
  );
}
