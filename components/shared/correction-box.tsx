"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * Bloco de correção: aparece quando um dado já preenchido é alterado. Pede o motivo
 * (obrigatório) e, se houver documentos, o documento de evidência (opcional).
 */
export function CorrectionBox({
  reason,
  onReason,
  evidenceId,
  onEvidence,
  documents,
  noDocumentsHint = "Para anexar um documento de evidência, envie-o antes na aba Documentos.",
}: {
  reason: string;
  onReason: (v: string) => void;
  evidenceId: string;
  onEvidence: (v: string) => void;
  documents?: { id: string; name: string }[];
  noDocumentsHint?: string;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-warning/40 bg-warning/10 p-3">
      <p className="text-xs font-semibold text-foreground">
        Você está alterando um dado que já estava preenchido. Isso é uma correção: o valor anterior, o novo, o motivo e quem corrigiu
        ficam registrados no histórico.
      </p>
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground" htmlFor="correction-reason">Motivo da correção *</label>
        <textarea
          id="correction-reason"
          value={reason}
          onChange={(e) => onReason(e.target.value)}
          rows={2}
          required
          minLength={10}
          placeholder="Ex.: extrato da administradora de 10/11 mostra outro valor"
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>
      {documents && documents.length ? (
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Documento de evidência (opcional)</label>
          <Select value={evidenceId} onValueChange={(v) => onEvidence(v ?? "none")}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sem documento</SelectItem>
              {documents.map((d) => (
                <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <p className="text-[11px] text-card-beige-muted-foreground">{noDocumentsHint}</p>
      )}
    </div>
  );
}
