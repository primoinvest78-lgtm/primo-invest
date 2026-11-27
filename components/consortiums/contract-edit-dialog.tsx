"use client";

import { Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateContract } from "@/lib/actions/consortiums";
import type { ConsortiumContract } from "@/lib/data/consortiums";
import { CONTRACT_STATUS_OPTIONS, contractStatusLabel } from "@/lib/utils/consortium-helpers";
import { OPERATION_TYPE_LABEL, ORIGIN_CHANNEL_LABEL, PRIMO_ROLE_LABEL } from "@/lib/utils/credit-letter-labels";
import { reportActionError } from "@/lib/utils/action-error";

export function ContractEditDialog({
  contract,
  clients,
  team = [],
}: {
  contract: ConsortiumContract;
  clients: { id: string; fullName: string }[];
  /** Membros da equipe para o campo Responsável. */
  team?: { id: string; fullName: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(contract.status);
  const [clientId, setClientId] = useState(contract.clientId ?? "none");
  const [operationType, setOperationType] = useState(contract.operationType ?? "none");
  const [originChannel, setOriginChannel] = useState(contract.originChannel ?? "none");
  const [primoRole, setPrimoRole] = useState(contract.primoRole || "TO_CONFIRM");
  const [responsibleId, setResponsibleId] = useState(contract.responsibleId ?? "none");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      const form = new FormData(event.currentTarget);

      function num(name: string): number | null {
        const raw = form.get(name);
        if (!raw) return null;
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
      }

      const result = await updateContract(contract.id, {
        administratorName: String(form.get("administratorName") ?? ""),
        contractNumber: String(form.get("contractNumber") ?? ""),
        consortiumType: String(form.get("consortiumType") ?? ""),
        groupNumber: String(form.get("groupNumber") ?? ""),
        quotaNumber: String(form.get("quotaNumber") ?? ""),
        assetDescription: String(form.get("assetDescription") ?? ""),
        creditAmount: num("creditAmount") ?? 0,
        installmentAmount: num("installmentAmount"),
        totalInstallments: num("totalInstallments") ?? 0,
        paidInstallments: num("paidInstallments") ?? 0,
        adminFeePercentage: num("adminFeePercentage"),
        reserveFundPercentage: num("reserveFundPercentage"),
        insuranceAmount: num("insuranceAmount"),
        startDate: String(form.get("startDate") ?? "") || null,
        endDate: String(form.get("endDate") ?? "") || null,
        contemplatedAt: String(form.get("contemplatedAt") ?? "") || null,
        status,
        clientId: clientId === "none" ? null : clientId,
        notes: String(form.get("notes") ?? ""),
        operation: {
          operationType: operationType === "none" ? null : operationType,
          originChannel: originChannel === "none" ? null : originChannel,
          originDetails: String(form.get("originDetails") ?? ""),
          primoRole,
          primoRoleDetails: String(form.get("primoRoleDetails") ?? ""),
          responsibleId: responsibleId === "none" ? null : responsibleId,
          quotaIdentifier: String(form.get("quotaIdentifier") ?? ""),
          adjustmentIndex: String(form.get("adjustmentIndex") ?? ""),
        },
      });
      if (!result.ok) {
        reportActionError(new Error(result.error), result.error);
        return;
      }

      setLoading(false);
      setOpen(false);
    } catch (error) {
      reportActionError(error, "Não foi possível salvar as alterações. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<button type="button" aria-label="Editar contrato" />}
        className="text-card-beige-muted-foreground transition-colors hover:text-accent"
      >
        <Pencil className="h-3.5 w-3.5" />
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar contrato</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-3">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Consórcio</p>
            <div className="grid grid-cols-2 gap-3">
              <Input name="administratorName" placeholder="Administradora" required defaultValue={contract.administratorName ?? ""} />
              <Input name="contractNumber" placeholder="Nº do contrato" defaultValue={contract.contractNumber ?? ""} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Input name="consortiumType" placeholder="Tipo (ex: imóvel)" required defaultValue={contract.consortiumType ?? ""} />
              <Input name="groupNumber" placeholder="Grupo" defaultValue={contract.groupNumber ?? ""} />
              <Input name="quotaNumber" placeholder="Cota" defaultValue={contract.quotaNumber ?? ""} />
            </div>
            <Input name="assetDescription" placeholder="Bem/serviço (ex: Apartamento 3 quartos)" defaultValue={contract.assetDescription ?? ""} />
            <div className="grid grid-cols-2 gap-3">
              <Input name="quotaIdentifier" placeholder="Identificação da cota (se diferente)" defaultValue={contract.quotaIdentifier ?? ""} />
              <Input name="adjustmentIndex" placeholder="Índice de reajuste (ex: INCC, IPCA)" defaultValue={contract.adjustmentIndex ?? ""} />
            </div>
          </div>

          <div className="space-y-3 border-t border-black/10 pt-4">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Operação</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Tipo de operação">
                <Select value={operationType} onValueChange={(v) => setOperationType(v ?? "none")}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Não informado" /></SelectTrigger>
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
                  <SelectTrigger className="w-full"><SelectValue placeholder="Não informada" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Não informada</SelectItem>
                    {Object.entries(ORIGIN_CHANNEL_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Input name="originDetails" placeholder="Detalhe da origem (ex: nome do parceiro ou de quem indicou)" defaultValue={contract.originDetails ?? ""} />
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
                  <SelectTrigger className="w-full"><SelectValue placeholder="Sem responsável" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem responsável</SelectItem>
                    {team.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.fullName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Input name="primoRoleDetails" placeholder="Observação sobre o papel do PRIMO (opcional)" defaultValue={contract.primoRoleDetails ?? ""} />
          </div>

          <div className="space-y-3 border-t border-black/10 pt-4">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Financeiro</p>
            <div className="grid grid-cols-2 gap-3">
              <Input
                name="creditAmount"
                type="number"
                step="0.01"
                placeholder="Valor do crédito"
                required
                defaultValue={contract.creditAmount ?? ""}
              />
              <Input
                name="installmentAmount"
                type="number"
                step="0.01"
                placeholder="Valor da parcela"
                defaultValue={contract.installmentAmount ?? ""}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                name="totalInstallments"
                type="number"
                placeholder="Total de parcelas"
                required
                defaultValue={contract.totalInstallments}
              />
              <Input
                name="paidInstallments"
                type="number"
                placeholder="Parcelas pagas"
                required
                defaultValue={contract.paidInstallments}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Input
                name="adminFeePercentage"
                type="number"
                step="0.01"
                placeholder="Taxa adm. (%)"
                defaultValue={contract.adminFeePercentage ?? ""}
              />
              <Input
                name="reserveFundPercentage"
                type="number"
                step="0.01"
                placeholder="Fundo reserva (%)"
                defaultValue={contract.reserveFundPercentage ?? ""}
              />
              <Input
                name="insuranceAmount"
                type="number"
                step="0.01"
                placeholder="Seguro (R$)"
                defaultValue={contract.insuranceAmount ?? ""}
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-black/10 pt-4">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Datas</p>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Adesão/início</label>
                <Input name="startDate" type="date" defaultValue={contract.startDate ?? ""} />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Prazo final</label>
                <Input name="endDate" type="date" defaultValue={contract.endDate ?? ""} />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Contemplação</label>
                <Input name="contemplatedAt" type="date" defaultValue={contract.contemplatedAt ?? ""} />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-black/10 pt-4">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Cliente e status</p>
            <Select value={clientId} onValueChange={(v) => setClientId(v ?? "none")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Titular" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem cliente vinculado</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={(v) => setStatus(v ?? "active")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                {CONTRACT_STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {contractStatusLabel(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 border-t border-black/10 pt-4">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Observações</p>
            <Textarea name="notes" placeholder="Observações internas sobre o contrato" rows={3} defaultValue={contract.notes ?? ""} />
          </div>

          <DialogFooter>
            <Button type="submit" disabled={loading}>
              {loading ? "Salvando..." : "Salvar"}
            </Button>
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
