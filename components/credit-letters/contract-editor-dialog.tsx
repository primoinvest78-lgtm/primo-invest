"use client";

import { Loader2, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { CorrectionBox } from "@/components/shared/correction-box";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateCreditLetterContract } from "@/lib/actions/credit-letters";
import type { ConsortiumContract } from "@/lib/data/consortiums";
import type { TeamMember } from "@/lib/data/credit-letters";
import { CONTRACT_STATUS_OPTIONS, contractStatusLabel } from "@/lib/utils/consortium-helpers";
import { isCorrection, MIN_CORRECTION_REASON } from "@/lib/utils/correction";
import {
  choiceOptions,
  OPERATION_TYPE_LABEL,
  ORIGIN_CHANNEL_LABEL,
  PRIMO_ROLE_LABEL,
  SELECTABLE_ORIGIN_CHANNELS,
  SELECTABLE_PRIMO_ROLES,
} from "@/lib/utils/credit-letter-labels";

const NONE = "none";

/** Campos operacionais: mudar não é correção (como nas funções do banco). */
const FREE = ["status", "paidInstallments", "notes"];

type Values = Record<string, string>;

function str(v: string | number | null | undefined): string {
  return v === null || v === undefined ? "" : String(v);
}

function initialValues(c: ConsortiumContract): Values {
  return {
    administratorName: str(c.administratorName),
    contractNumber: str(c.contractNumber),
    consortiumType: str(c.consortiumType),
    groupNumber: str(c.groupNumber),
    quotaNumber: str(c.quotaNumber),
    assetDescription: str(c.assetDescription),
    creditAmount: str(c.creditAmount),
    installmentAmount: str(c.installmentAmount),
    totalInstallments: str(c.totalInstallments),
    paidInstallments: str(c.paidInstallments),
    adminFeePercentage: str(c.adminFeePercentage),
    reserveFundPercentage: str(c.reserveFundPercentage),
    insuranceAmount: str(c.insuranceAmount),
    startDate: str(c.startDate),
    endDate: str(c.endDate),
    contemplatedAt: str(c.contemplatedAt),
    status: str(c.status),
    notes: str(c.notes),
    operationType: str(c.operationType),
    originChannel: str(c.originChannel),
    originDetails: str(c.originDetails),
    primoRole: c.primoRole && c.primoRole !== "TO_CONFIRM" ? c.primoRole : "",
    primoRoleDetails: str(c.primoRoleDetails),
    responsibleId: str(c.responsibleId),
    quotaIdentifier: str(c.quotaIdentifier),
    adjustmentIndex: str(c.adjustmentIndex),
  };
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "space-y-1 sm:col-span-2" : "space-y-1"}>
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 border-t border-black/10 pt-4 first:border-t-0 first:pt-0">
      <p className="text-label font-bold uppercase text-card-beige-muted-foreground">{title}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

/**
 * Editor ÚNICO do contrato (Etapa 3e) — usado na ficha da carta, na Carteira
 * e na página do contrato em Consórcios. Grava contrato + operação de uma
 * vez (ou tudo, ou nada). O titular não muda aqui: isso é Transferência.
 */
export function ContractEditorDialog({
  contract,
  team,
  documents,
  variant = "icon",
}: {
  contract: ConsortiumContract;
  team: TeamMember[];
  /** Documentos do contrato, para a evidência de uma correção. */
  documents?: { id: string; name: string }[];
  variant?: "icon" | "button";
}) {
  const router = useRouter();
  const original = initialValues(contract);
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<Values>(original);
  const [reason, setReason] = useState("");
  const [evidenceId, setEvidenceId] = useState(NONE);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const correcting = isCorrection(original, v, FREE);
  const set = (k: string) => (value: string) => setV((s) => ({ ...s, [k]: value }));
  const num = (k: string) => (v[k].trim() === "" ? null : Number(v[k]));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (correcting && reason.trim().length < MIN_CORRECTION_REASON) {
      setError(`Informe o motivo da correção (pelo menos ${MIN_CORRECTION_REASON} caracteres).`);
      return;
    }
    setSaving(true);
    const result = await updateCreditLetterContract({
      contractId: contract.id,
      contract: {
        administratorName: v.administratorName,
        contractNumber: v.contractNumber,
        consortiumType: v.consortiumType,
        groupNumber: v.groupNumber,
        quotaNumber: v.quotaNumber,
        assetDescription: v.assetDescription,
        creditAmount: num("creditAmount"),
        installmentAmount: num("installmentAmount"),
        totalInstallments: num("totalInstallments"),
        paidInstallments: num("paidInstallments"),
        adminFeePercentage: num("adminFeePercentage"),
        reserveFundPercentage: num("reserveFundPercentage"),
        insuranceAmount: num("insuranceAmount"),
        startDate: v.startDate || null,
        endDate: v.endDate || null,
        contemplatedAt: v.contemplatedAt || null,
        status: v.status,
        notes: v.notes,
      },
      operation: {
        operationType: v.operationType || null,
        originChannel: v.originChannel || null,
        originDetails: v.originDetails,
        primoRole: v.primoRole || "TO_CONFIRM",
        primoRoleDetails: v.primoRoleDetails,
        responsibleId: v.responsibleId || null,
        quotaIdentifier: v.quotaIdentifier,
        adjustmentIndex: v.adjustmentIndex,
      },
      reason: correcting ? reason : "",
      evidenceDocumentId: correcting && evidenceId !== NONE ? evidenceId : null,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  const text = (k: string, label: string, props: React.ComponentProps<typeof Input> = {}, wide = false) => (
    <Field label={label} wide={wide}>
      <Input id={`contract-${k}`} value={v[k]} onChange={(e) => set(k)(e.target.value)} {...props} />
    </Field>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setV(original);
          setReason("");
          setEvidenceId(NONE);
          setError(null);
        }
      }}
    >
      {variant === "button" ? (
        <DialogTrigger
          render={<button type="button" />}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-secondary-foreground transition-colors hover:border-primary hover:bg-white/15"
        >
          <Pencil className="h-3.5 w-3.5" /> Editar contrato
        </DialogTrigger>
      ) : (
        <DialogTrigger
          render={<button type="button" aria-label="Editar contrato" title="Editar contrato" />}
          className="text-card-beige-muted-foreground transition-colors hover:text-accent"
        >
          <Pencil className="h-3.5 w-3.5" />
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar contrato</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">
            Titular: <strong>{contract.clientName ?? "—"}</strong>. Para mudar o titular, registre em{" "}
            <Link href="/cartas-de-credito/transferencias" className="font-semibold text-accent hover:underline">
              Transferências
            </Link>{" "}
            (exige a anuência da administradora).
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Section title="Contrato">
            {text("administratorName", "Administradora *", { required: true })}
            {text("contractNumber", "Nº do contrato")}
            {text("consortiumType", "Tipo (ex.: imóvel)", { required: true })}
            {text("assetDescription", "Bem ou serviço")}
            {text("groupNumber", "Grupo")}
            {text("quotaNumber", "Cota")}
          </Section>

          <Section title="Financeiro">
            {text("creditAmount", "Valor do crédito *", { type: "number", step: "0.01", min: 0, required: true })}
            {text("installmentAmount", "Valor da parcela", { type: "number", step: "0.01", min: 0 })}
            {text("totalInstallments", "Total de parcelas *", { type: "number", min: 1, required: true })}
            {text("paidInstallments", "Parcelas pagas", { type: "number", min: 0 })}
            {text("adminFeePercentage", "Taxa de administração (%)", { type: "number", step: "0.01", min: 0 })}
            {text("reserveFundPercentage", "Fundo de reserva (%)", { type: "number", step: "0.01", min: 0 })}
            {text("insuranceAmount", "Seguro (R$)", { type: "number", step: "0.01", min: 0 })}
            {text("adjustmentIndex", "Índice de reajuste")}
          </Section>

          <Section title="Datas e situação">
            {text("startDate", "Adesão / início", { type: "date" })}
            {text("endDate", "Prazo final", { type: "date" })}
            {text("contemplatedAt", "Contemplação", { type: "date" })}
            <Field label="Situação">
              <Select value={v.status} onValueChange={(x) => set("status")(String(x ?? v.status))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CONTRACT_STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>{contractStatusLabel(s)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </Section>

          <Section title="Operação da carta">
            <Field label="Tipo de operação">
              <Select value={v.operationType || NONE} onValueChange={(x) => set("operationType")(x === NONE ? "" : String(x))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Não informado</SelectItem>
                  {Object.entries(OPERATION_TYPE_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Origem">
              <Select value={v.originChannel || NONE} onValueChange={(x) => set("originChannel")(x === NONE ? "" : String(x))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Não informada</SelectItem>
                  {choiceOptions(ORIGIN_CHANNEL_LABEL, SELECTABLE_ORIGIN_CHANNELS, contract.originChannel).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {text("originDetails", "Detalhe da origem (ex.: quem indicou)", {}, true)}
            <Field label="Papel da Primo Invest nesta operação">
              <Select value={v.primoRole || "TO_CONFIRM"} onValueChange={(x) => set("primoRole")(x === "TO_CONFIRM" ? "" : String(x))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {choiceOptions(PRIMO_ROLE_LABEL, SELECTABLE_PRIMO_ROLES, contract.primoRole).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Responsável pela operação">
              <Select value={v.responsibleId || NONE} onValueChange={(x) => set("responsibleId")(x === NONE ? "" : String(x))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sem responsável</SelectItem>
                  {team.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.fullName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {text("primoRoleDetails", "Observação sobre o papel (opcional)", {}, true)}
            {text("quotaIdentifier", "Identificador da cota na administradora")}
          </Section>

          <div className="space-y-1 border-t border-black/10 pt-4">
            <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground" htmlFor="contract-notes">
              Observações internas
            </label>
            <Textarea id="contract-notes" value={v.notes} onChange={(e) => set("notes")(e.target.value)} rows={3} />
          </div>

          {correcting ? (
            <CorrectionBox
              reason={reason}
              onReason={setReason}
              evidenceId={evidenceId}
              onEvidence={setEvidenceId}
              documents={documents}
              noDocumentsHint="Para anexar um documento de evidência, envie-o antes em Documentos da carta."
            />
          ) : (
            <p className="text-[11px] text-card-beige-muted-foreground">
              Preencher campo vazio, mudar a situação, as parcelas pagas ou as observações não pede motivo. Mudar um dado já
              preenchido pede.
            </p>
          )}

          {error ? (
            <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {correcting ? "Salvar correção" : "Salvar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
