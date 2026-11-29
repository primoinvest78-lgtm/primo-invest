"use client";

import { Loader2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createLead } from "@/lib/actions/leads";
import type { TeamMember } from "@/lib/data/credit-letters";

/** Origens do cadastro manual (sem "Parceiro": a Primo Invest não trabalha com parcerias). */
const SOURCES: [string, string][] = [
  ["indicação", "Indicação"],
  ["site", "Site"],
  ["whatsapp", "WhatsApp"],
  ["campanha", "Campanha"],
  ["evento", "Evento"],
  ["redes sociais", "Redes sociais"],
  ["outro", "Outro"],
];
const NONE = "none";

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "space-y-1 sm:col-span-2" : "space-y-1"}>
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function toNumber(v: string): number | null {
  const s = v.trim();
  if (!s) return null;
  return s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
}

/** Cadastro manual de lead: entra na esteira como "Novo" e abre a ficha do lead. */
export function NewLeadDialog({ team }: { team: TeamMember[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState(NONE);
  const [interest, setInterest] = useState("");
  const [productInterest, setProductInterest] = useState("");
  const [netWorth, setNetWorth] = useState("");
  const [objective, setObjective] = useState("");
  const [notes, setNotes] = useState("");
  const [advisor, setAdvisor] = useState(NONE);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const value = toNumber(netWorth);
    if (netWorth.trim() && (value === null || !Number.isFinite(value))) return setError("Patrimônio estimado inválido.");
    setSaving(true);
    const r = await createLead({
      name,
      email,
      phone,
      source: source === NONE ? "" : source,
      interest,
      productInterest,
      estimatedNetWorth: value,
      objective,
      notes,
      assignedAdvisorId: advisor === NONE ? null : advisor,
    });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.push(`/leads/${r.id}`);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger render={<Button className="h-10 gap-2 rounded-xl px-4 font-bold shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
        <Plus className="h-4 w-4" /> Novo lead
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Novo lead</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">Entra na esteira como “Novo”. Depois de qualificado, vira cliente pelo botão da ficha do lead.</p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nome *" wide>
              <Input id="lead-nome" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={160} />
            </Field>
            <Field label="E-mail">
              <Input id="lead-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} />
            </Field>
            <Field label="Telefone / WhatsApp">
              <Input id="lead-telefone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder="(11) 90000-0000" />
            </Field>
            <Field label="Origem">
              <Select value={source} onValueChange={(v) => setSource(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Não informada</SelectItem>
                  {SOURCES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Responsável">
              <Select value={advisor} onValueChange={(v) => setAdvisor(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sem responsável</SelectItem>
                  {team.map((t) => <SelectItem key={t.id} value={t.id}>{t.fullName || "Sem nome"}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Interesse">
              <Input id="lead-interesse" value={interest} onChange={(e) => setInterest(e.target.value)} maxLength={160} placeholder="Ex.: carta de crédito para imóvel" />
            </Field>
            <Field label="Produto de interesse">
              <Input id="lead-produto" value={productInterest} onChange={(e) => setProductInterest(e.target.value)} maxLength={160} placeholder="Ex.: consórcio imobiliário" />
            </Field>
            <Field label="Patrimônio estimado (R$)">
              <Input id="lead-patrimonio" inputMode="decimal" value={netWorth} onChange={(e) => setNetWorth(e.target.value)} placeholder="0,00" />
            </Field>
            <Field label="Objetivo">
              <Input id="lead-objetivo" value={objective} onChange={(e) => setObjective(e.target.value)} maxLength={200} />
            </Field>
            <Field label="Observações" wide>
              <Textarea id="lead-obs" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} />
            </Field>
          </div>
          <p className="text-[11px] text-card-beige-muted-foreground">Informe pelo menos um contato: e-mail ou telefone.</p>
          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Cadastrar lead</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
