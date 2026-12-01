"use client";

import { Building2, Pencil, Plus, Power } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveAdministrator, setAdministratorStatus } from "@/lib/actions/credit-letters";
import type { Administrator } from "@/lib/data/credit-letters";
import { reportActionError } from "@/lib/utils/action-error";
import { formatCnpj } from "@/lib/utils/cnpj";

function AdministratorDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Administrator | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const form = new FormData(event.currentTarget);
      const result = await saveAdministrator({
        id: editing?.id ?? null,
        name: String(form.get("name") ?? ""),
        legalName: String(form.get("legalName") ?? ""),
        cnpj: String(form.get("cnpj") ?? ""),
        website: String(form.get("website") ?? ""),
        notes: String(form.get("notes") ?? ""),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      router.refresh();
    } catch (e) {
      reportActionError(e, "Não foi possível salvar a administradora. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar administradora" : "Nova administradora"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label="Nome *">
            <Input name="name" required minLength={2} defaultValue={editing?.name ?? ""} placeholder="Ex.: nome da administradora do consórcio" />
          </Field>
          <Field label="Razão social">
            <Input name="legalName" defaultValue={editing?.legalName ?? ""} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="CNPJ">
              <Input name="cnpj" inputMode="numeric" defaultValue={editing?.cnpj ? formatCnpj(editing.cnpj) : ""} placeholder="00.000.000/0000-00" />
            </Field>
            <Field label="Site">
              <Input name="website" defaultValue={editing?.website ?? ""} placeholder="https://" />
            </Field>
          </div>
          <Field label="Observações">
            <Textarea name="notes" rows={2} defaultValue={editing?.notes ?? ""} />
          </Field>
          <p className="text-[11px] text-card-beige-muted-foreground">
            A administradora é quem administra os grupos. A Primo Invest não é apresentado como administradora.
          </p>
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

export function AdministratorsView({ administrators, canEdit }: { administrators: Administrator[]; canEdit: boolean }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<{ open: boolean; editing: Administrator | null; key: number }>({ open: false, editing: null, key: 0 });
  const [busyId, setBusyId] = useState<string | null>(null);
  const open = (editing: Administrator | null) => setDialog((d) => ({ open: true, editing, key: d.key + 1 }));

  async function toggle(a: Administrator) {
    setBusyId(a.id);
    try {
      const result = await setAdministratorStatus(a.id, a.status === "ACTIVE" ? "INACTIVE" : "ACTIVE");
      if (!result.ok) reportActionError(new Error(result.error), result.error);
      else router.refresh();
    } catch (e) {
      reportActionError(e, "Não foi possível alterar a situação. Tente de novo.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {canEdit ? (
        <div className="flex justify-end">
          <Button type="button" onClick={() => open(null)} className="gap-1.5">
            <Plus className="h-4 w-4" /> Nova administradora
          </Button>
        </div>
      ) : null}

      {administrators.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body-sm text-card-beige-muted-foreground">Nenhuma administradora cadastrada ainda.</p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {administrators.map((a, i) => (
            <motion.li
              key={a.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.03 }}
              whileHover={{ y: -2 }}
              className={`card-premium flex flex-col gap-3 rounded-2xl p-5 ${a.status === "INACTIVE" ? "opacity-60" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 break-words text-sm font-bold text-foreground">{a.name}</p>
                    <p className="line-clamp-2 break-words text-xs text-card-beige-muted-foreground">{a.legalName ?? "Razão social não informada"}</p>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${a.status === "ACTIVE" ? "border-success/35 bg-success/10 text-success" : "border-black/15 text-card-beige-muted-foreground"}`}>
                  {a.status === "ACTIVE" ? "Ativa" : "Inativa"}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">CNPJ</dt>
                  <dd className="tabular-nums text-foreground">{a.cnpj ? formatCnpj(a.cnpj) : "Não informado"}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Cartas vigentes</dt>
                  <dd className="tabular-nums text-foreground">{a.letterCount}</dd>
                </div>
              </dl>
              {a.origin === "MIGRATED_FROM_TEXT" && !a.cnpj ? (
                <p className="text-[11px] text-card-beige-muted-foreground">Criada a partir dos contratos já existentes. Complete o CNPJ.</p>
              ) : null}
              {canEdit ? (
                <div className="mt-auto flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => open(a)}
                    className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => toggle(a)}
                    disabled={busyId === a.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary disabled:opacity-50"
                  >
                    <Power className="h-3.5 w-3.5" /> {a.status === "ACTIVE" ? "Desativar" : "Reativar"}
                  </button>
                </div>
              ) : null}
            </motion.li>
          ))}
        </ul>
      )}

      <AdministratorDialog
        key={dialog.key}
        open={dialog.open}
        onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
        editing={dialog.editing}
      />
    </div>
  );
}
