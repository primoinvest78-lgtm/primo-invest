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
import type { TeamMember } from "@/lib/data/credit-letters";
import { reportActionError } from "@/lib/utils/action-error";
import { OPERATION_TYPE_LABEL, ORIGIN_CHANNEL_LABEL, PRIMO_ROLE_LABEL } from "@/lib/utils/credit-letter-labels";

/**
 * Edita só os dados da OPERAÇÃO da carta (tipo, origem, papel do PRIMO, responsável…).
 * Os dados do contrato (crédito, parcelas, datas) continuam sendo editados em Consórcios.
 */
export function OperationEditDialog({
  letter,
  team,
  variant = "icon",
}: {
  letter: ConsortiumContract;
  team: TeamMember[];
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const form = new FormData(event.currentTarget);
      const result = await updateCreditLetterOperation({
        contractId: letter.id,
        operationType: operationType === "none" ? null : operationType,
        originChannel: originChannel === "none" ? null : originChannel,
        originDetails: String(form.get("originDetails") ?? ""),
        primoRole,
        primoRoleDetails: String(form.get("primoRoleDetails") ?? ""),
        responsibleId: responsibleId === "none" ? null : responsibleId,
        quotaIdentifier: String(form.get("quotaIdentifier") ?? ""),
        adjustmentIndex: String(form.get("adjustmentIndex") ?? ""),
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
                  {Object.entries(ORIGIN_CHANNEL_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Input name="originDetails" placeholder="Detalhe da origem (ex: nome do parceiro ou de quem indicou)" defaultValue={letter.originDetails ?? ""} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Papel do PRIMO nesta operação">
              <Select value={primoRole} onValueChange={(v) => setPrimoRole(v ?? "TO_CONFIRM")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PRIMO_ROLE_LABEL).map(([value, label]) => (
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
          <Input name="primoRoleDetails" placeholder="Observação sobre o papel do PRIMO (opcional)" defaultValue={letter.primoRoleDetails ?? ""} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input name="quotaIdentifier" placeholder="Identificação da cota (se diferente)" defaultValue={letter.quotaIdentifier ?? ""} />
            <Input name="adjustmentIndex" placeholder="Índice de reajuste (ex: INCC, IPCA)" defaultValue={letter.adjustmentIndex ?? ""} />
          </div>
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
