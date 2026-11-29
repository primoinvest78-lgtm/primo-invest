"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { updateCreditLetterOperation } from "@/lib/actions/credit-letters";
import type { ConsortiumContract } from "@/lib/data/consortiums";
import type { CreditLetterDocument, TeamMember } from "@/lib/data/credit-letters";
import { reportActionError } from "@/lib/utils/action-error";
import {
  choiceOptions,
  OPERATION_TYPE_LABEL,
  ORIGIN_CHANNEL_LABEL,
  PRIMO_ROLE_LABEL,
  SELECTABLE_ORIGIN_CHANNELS,
  SELECTABLE_PRIMO_ROLES,
} from "@/lib/utils/credit-letter-labels";

/**
 * Edita só os dados da OPERAÇÃO da carta (tipo, origem, papel da Primo Invest, responsável…).
 * Os dados do contrato (crédito, parcelas, datas) continuam sendo editados em Consórcios.
 */
export function OperationEditDialog({
  letter,
  team,
  documents,
  variant = "icon",
}: {
  letter: ConsortiumContract;
  team: TeamMember[];
  /** Documentos da carta, para escolher a evidência da correção (só na ficha). */
  documents?: CreditLetterDocument[];
  variant?: "icon" | "button";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [operationType, setOperationType] = useState(letter.operationType ?? "none");
  const [originChannel, setOriginChannel] = useState(letter.originChannel ?? "none");
  const [primoRole, setPrimoRole] = useState(letter.primoRole || "TO_CONFIRM");
  const [responsibleId, setResponsibleId] = useState(letter.responsibleId ?? "none");
  const [originDetails, setOriginDetails] = useState(letter.originDetails ?? "");
  const [primoRoleDetails, setPrimoRoleDetails] = useState(letter.primoRoleDetails ?? "");
  const [quotaIdentifier, setQuotaIdentifier] = useState(letter.quotaIdentifier ?? "");
  const [adjustmentIndex, setAdjustmentIndex] = useState(letter.adjustmentIndex ?? "");
  const [reason, setReason] = useState("");
  const [evidenceId, setEvidenceId] = useState("none");

  // Correção = um dado que JÁ estava preenchido muda. Preencher campo vazio não exige motivo.
  const norm = (v: string | null | undefined) => (v ?? "").trim();
  const pairs: [string | null | undefined, string][] = [
    [letter.operationType, operationType === "none" ? "" : operationType],
    [letter.originChannel, originChannel === "none" ? "" : originChannel],
    [letter.originDetails, originDetails],
    [letter.primoRole && letter.primoRole !== "TO_CONFIRM" ? letter.primoRole : "", primoRole === "TO_CONFIRM" ? "" : primoRole],
    [letter.primoRoleDetails, primoRoleDetails],
    [letter.responsibleId, responsibleId === "none" ? "" : responsibleId],
    [letter.quotaIdentifier, quotaIdentifier],
    [letter.adjustmentIndex, adjustmentIndex],
  ];
  const isCorrection = pairs.some(([before, after]) => norm(before) !== "" && norm(before) !== norm(after));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (isCorrection && reason.trim().length < 10) {
        setError("Informe o motivo da correção (pelo menos 10 caracteres).");
        return;
      }
      const result = await updateCreditLetterOperation({
        contractId: letter.id,
        operationType: operationType === "none" ? null : operationType,
        originChannel: originChannel === "none" ? null : originChannel,
        originDetails,
        primoRole,
        primoRoleDetails,
        responsibleId: responsibleId === "none" ? null : responsibleId,
        quotaIdentifier,
        adjustmentIndex,
        reason,
        evidenceDocumentId: evidenceId === "none" ? null : evidenceId,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    } catch (e) {
      reportActionError(e, "Não foi possível salvar os dados da operação. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {variant === "button" ? (
        <DialogTrigger
          render={<button type="button" />}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-secondary-foreground transition-colors hover:border-primary hover:bg-white/15"
        >
          <Pencil className="h-3.5 w-3.5" /> Editar operação
        </DialogTrigger>
      ) : (
        <DialogTrigger
          render={<button type="button" aria-label="Editar dados da operação" title="Editar dados da operação" />}
          className="text-card-beige-muted-foreground transition-colors hover:text-accent"
        >
          <Pencil className="h-3.5 w-3.5" />
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Dados da operação</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs text-card-beige-muted-foreground">
            Crédito, parcelas e datas do contrato continuam sendo editados em <strong>Consórcios → Contratos</strong>.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Tipo de operação">
              <Select value={operationType} onValueChange={(v) => setOperationType(v ?? "none")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Não informado</SelectItem>
                  {Object.entries(OPERATION_TYPE_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Origem">
              <Select value={originChannel} onValueChange={(v) => setOriginChannel(v ?? "none")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Não informada</SelectItem>
                  {choiceOptions(ORIGIN_CHANNEL_LABEL, SELECTABLE_ORIGIN_CHANNELS, letter.originChannel).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Input name="originDetails" placeholder="Detalhe da origem (ex.: nome de quem indicou ou da campanha)" value={originDetails} onChange={(e) => setOriginDetails(e.target.value)} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Papel da Primo Invest nesta operação">
              <Select value={primoRole} onValueChange={(v) => setPrimoRole(v ?? "TO_CONFIRM")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {choiceOptions(PRIMO_ROLE_LABEL, SELECTABLE_PRIMO_ROLES, letter.primoRole).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Responsável pela operação">
              <Select value={responsibleId} onValueChange={(v) => setResponsibleId(v ?? "none")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem responsável</SelectItem>
                  {team.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.fullName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Input name="primoRoleDetails" placeholder="Observação sobre o papel da Primo Invest (opcional)" value={primoRoleDetails} onChange={(e) => setPrimoRoleDetails(e.target.value)} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input name="quotaIdentifier" placeholder="Identificação da cota (se diferente)" value={quotaIdentifier} onChange={(e) => setQuotaIdentifier(e.target.value)} />
            <Input name="adjustmentIndex" placeholder="Índice de reajuste (ex: INCC, IPCA)" value={adjustmentIndex} onChange={(e) => setAdjustmentIndex(e.target.value)} />
          </div>
          {isCorrection ? (
            <div className="space-y-3 rounded-xl border border-warning/40 bg-warning/10 p-3">
              <p className="text-xs font-semibold text-foreground">
                Você está alterando um dado que já estava preenchido. Isso é uma correção: o valor anterior, o novo, o motivo e quem corrigiu
                ficam registrados no Histórico da carta.
              </p>
              <Field label="Motivo da correção *">
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  required
                  minLength={10}
                  placeholder="Ex.: extrato da administradora de 10/11 mostra índice IPCA"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </Field>
              {documents && documents.length ? (
                <Field label="Documento de evidência (opcional)">
                  <Select value={evidenceId} onValueChange={(v) => setEvidenceId(v ?? "none")}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sem documento</SelectItem>
                      {documents.map((d) => (
                        <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : (
                <p className="text-[11px] text-card-beige-muted-foreground">Para anexar um documento de evidência, faça a correção pela ficha da carta.</p>
              )}
            </div>
          ) : null}
          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground" role="alert">{error}</p> : null}
          <DialogFooter>
            <Button type="submit" disabled={loading}>{loading ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
