"use client";

import { Loader2, Lock, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { CorrectionBox } from "@/components/shared/correction-box";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { updateClientProfile, type ClientProfileFields } from "@/lib/actions/client-profile";
import { isCorrection, MIN_CORRECTION_REASON } from "@/lib/utils/correction";

const STATUS_OPTIONS = [
  { value: "active", label: "Ativo" },
  { value: "inactive", label: "Inativo" },
  { value: "prospect", label: "Prospect" },
];

/** Situação e assessor são operacionais: mudar não é correção (não pede motivo). */
const FREE_FIELDS = ["status", "assigned_advisor_id"];

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
      {hint ? <p className="text-[11px] text-card-beige-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * Editar cadastro do cliente (Etapa 3d). Preencher campo vazio é livre;
 * mudar um dado já preenchido pede motivo e fica no histórico. O CPF/CNPJ já
 * preenchido só é alterável com a permissão "Corrigir documento do cliente".
 * Todas as regras valem no banco (update_client_profile).
 */
export function ClientEditDialog({
  client,
  team,
  canCorrectDocument,
  compact = false,
}: {
  client: ClientProfileFields & { id: string };
  team: { id: string; fullName: string }[];
  canCorrectDocument: boolean;
  /** Só o lápis (lista de clientes). */
  compact?: boolean;
}) {
  const router = useRouter();
  const original: ClientProfileFields = {
    full_name: client.full_name ?? "",
    preferred_name: client.preferred_name ?? "",
    email: client.email ?? "",
    phone: client.phone ?? "",
    birth_date: client.birth_date ?? "",
    status: client.status ?? "active",
    assigned_advisor_id: client.assigned_advisor_id ?? "",
    document_number: client.document_number ?? "",
  };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ClientProfileFields>(original);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const correcting = isCorrection(original, form, FREE_FIELDS);
  const documentLocked = Boolean(original.document_number) && !canCorrectDocument;
  const set = (k: keyof ClientProfileFields) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (correcting && reason.trim().length < MIN_CORRECTION_REASON) {
      setError(`Informe o motivo da correção (pelo menos ${MIN_CORRECTION_REASON} caracteres).`);
      return;
    }
    const changed = Object.fromEntries(
      (Object.keys(form) as (keyof ClientProfileFields)[]).filter((k) => form[k] !== original[k]).map((k) => [k, form[k]]),
    ) as Partial<ClientProfileFields>;
    if (Object.keys(changed).length === 0) {
      setOpen(false);
      return;
    }
    setSaving(true);
    const result = await updateClientProfile({ clientId: client.id, fields: changed, reason }).catch(() => ({
      ok: false as const,
      error: "Não foi possível salvar o cadastro. Verifique a conexão e tente de novo.",
    }));
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    setReason("");
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setForm(original);
          setReason("");
          setError(null);
        }
      }}
    >
      {compact ? (
        <DialogTrigger
          render={<button type="button" aria-label={`Editar ${original.full_name}`} title="Editar cadastro" />}
          className="inline-flex size-9 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10"
        >
          <Pencil className="h-4 w-4" />
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button size="sm" className="font-semibold shadow-md shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
          <Pencil className="h-3.5 w-3.5" />
          Editar cadastro
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Editar cadastro do cliente</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nome completo *">
              <Input id="client-full-name" value={form.full_name} onChange={(e) => set("full_name")(e.target.value)} required />
            </Field>
            <Field label="Nome social / como prefere ser chamado">
              <Input id="client-preferred-name" value={form.preferred_name} onChange={(e) => set("preferred_name")(e.target.value)} />
            </Field>
            <Field label="E-mail">
              <Input id="client-email" type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} />
            </Field>
            <Field label="Telefone">
              <Input id="client-phone" inputMode="tel" value={form.phone} onChange={(e) => set("phone")(e.target.value)} />
            </Field>
            <Field label="Nascimento">
              <Input id="client-birth" type="date" value={form.birth_date} onChange={(e) => set("birth_date")(e.target.value)} />
            </Field>
            <Field
              label="CPF / CNPJ"
              hint={documentLocked ? "Para corrigir o documento é preciso a permissão \"Corrigir documento do cliente\"." : undefined}
            >
              <div className="relative">
                <Input
                  id="client-document"
                  value={form.document_number}
                  onChange={(e) => set("document_number")(e.target.value)}
                  disabled={documentLocked}
                  className={documentLocked ? "pr-8" : undefined}
                />
                {documentLocked ? <Lock className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-card-beige-muted-foreground" /> : null}
              </div>
            </Field>
            <Field label="Situação">
              <Select value={form.status} onValueChange={(v) => set("status")(String(v ?? "active"))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Assessor responsável">
              <Select value={form.assigned_advisor_id || "none"} onValueChange={(v) => set("assigned_advisor_id")(v === "none" ? "" : String(v))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem assessor</SelectItem>
                  {original.assigned_advisor_id && !team.some((t) => t.id === original.assigned_advisor_id) ? (
                    <SelectItem value={original.assigned_advisor_id}>Assessor atual (sem acesso ativo)</SelectItem>
                  ) : null}
                  {team.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.fullName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          {correcting ? (
            <CorrectionBox reason={reason} onReason={setReason} evidenceId="none" onEvidence={() => {}} noDocumentsHint="" />
          ) : (
            <p className="text-[11px] text-card-beige-muted-foreground">
              Preencher um campo vazio, mudar a situação ou o assessor não pede motivo. Mudar um dado já preenchido pede.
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
