"use client";

import { Loader2, Pencil, Plus, Power } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveCommissionRule, setCommissionRuleActive } from "@/lib/actions/commissions";
import type { TeamMember } from "@/lib/data/credit-letters";
import {
  OPERATION_LABEL,
  previewAmount,
  ROLE_LABEL,
  ruleTargetLabel,
  ruleValueLabel,
  type CommissionCalc,
  type CommissionRule,
  type MemberRole,
  type OperationTypeCode,
} from "@/lib/utils/commissions";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

const ANY = "any";
type Target = "team" | "role" | "member";

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "space-y-1 sm:col-span-2" : "space-y-1"}>
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function toNumber(v: string): number {
  const s = v.trim();
  // "1.234,56" ou "1,5" → formato brasileiro; "1.5" → ponto como decimal.
  return s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
}

function RuleDialog({ rule, team, today }: { rule?: CommissionRule; team: TeamMember[]; today: string }) {
  const router = useRouter();
  const editing = Boolean(rule);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(rule?.name ?? "");
  const [target, setTarget] = useState<Target>(rule?.memberUserId ? "member" : rule?.memberRole ? "role" : "team");
  const [memberId, setMemberId] = useState(rule?.memberUserId ?? team[0]?.id ?? "");
  const [role, setRole] = useState<MemberRole>(rule?.memberRole ?? "advisor");
  const [operation, setOperation] = useState<string>(rule?.operationType ?? ANY);
  const [calc, setCalc] = useState<CommissionCalc>(rule?.calcType ?? "percent");
  const [value, setValue] = useState(
    rule ? String((rule.calcType === "percent" ? rule.percent : rule.fixedAmount) ?? "").replace(".", ",") : "",
  );
  const [validFrom, setValidFrom] = useState(rule?.validFrom ?? today);
  const [validUntil, setValidUntil] = useState(rule?.validUntil ?? "");
  const [notes, setNotes] = useState(rule?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const n = toNumber(value);
  const preview = Number.isFinite(n) && n > 0 ? previewAmount({ calcType: calc, percent: n, fixedAmount: n }, 100000) : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!Number.isFinite(n) || n <= 0) return setError(calc === "percent" ? "Informe o percentual." : "Informe o valor fixo.");
    if (target === "member" && !memberId) return setError("Escolha a pessoa.");
    setSaving(true);
    const r = await saveCommissionRule({
      id: rule?.id,
      name,
      memberUserId: target === "member" ? memberId : null,
      memberRole: target === "role" ? role : null,
      operationType: operation === ANY ? null : (operation as OperationTypeCode),
      calcType: calc,
      percent: calc === "percent" ? n : null,
      fixedAmount: calc === "fixed" ? n : null,
      validFrom,
      validUntil: validUntil || null,
      notes,
    });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      {editing ? (
        <DialogTrigger render={<Button variant="ghost" size="sm" aria-label="Editar regra" />}>
          <Pencil className="h-3.5 w-3.5" /> Editar
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button className="h-10 gap-2 rounded-xl px-4 font-bold shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
          <Plus className="h-4 w-4" /> Nova regra
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar regra de comissão" : "Nova regra de comissão"}</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">
            Mudar a regra não muda comissões já calculadas: elas guardam o valor da época.
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nome da regra *" wide>
              <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={3} maxLength={120} placeholder="Ex.: Assessores — nova cota" />
            </Field>
            <Field label="Vale para *">
              <Select value={target} onValueChange={(v) => setTarget((v as Target) ?? "team")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="team">Toda a equipe</SelectItem>
                  <SelectItem value="role">Um perfil</SelectItem>
                  <SelectItem value="member">Uma pessoa</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {target === "role" ? (
              <Field label="Perfil *">
                <Select value={role} onValueChange={(v) => setRole((v as MemberRole) ?? "advisor")}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ROLE_LABEL) as MemberRole[]).filter((r) => r !== "viewer").map((r) => (
                      <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : target === "member" ? (
              <Field label="Pessoa *">
                <Select value={memberId} onValueChange={(v) => setMemberId(String(v ?? ""))}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {team.map((t) => <SelectItem key={t.id} value={t.id}>{t.fullName || "Sem nome"}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            ) : <div />}
            <Field label="Tipo de operação">
              <Select value={operation} onValueChange={(v) => setOperation(String(v ?? ANY))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Qualquer operação</SelectItem>
                  {(Object.keys(OPERATION_LABEL) as OperationTypeCode[]).map((o) => <SelectItem key={o} value={o}>{OPERATION_LABEL[o]}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Cálculo *">
              <Select value={calc} onValueChange={(v) => setCalc((v as CommissionCalc) ?? "percent")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="percent">Percentual do crédito</SelectItem>
                  <SelectItem value="fixed">Valor fixo por operação</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label={calc === "percent" ? "Percentual (%) *" : "Valor (R$) *"}>
              <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} required placeholder={calc === "percent" ? "Ex.: 1,5" : "Ex.: 500,00"} />
            </Field>
            <div className="flex items-end text-[11px] text-card-beige-muted-foreground">
              {preview !== null ? <span>Numa carta de R$ 100.000,00: <b className="text-foreground">{formatCurrencyBRL(preview)}</b></span> : null}
            </div>
            <Field label="Vale a partir de *">
              <Input type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} required />
            </Field>
            <Field label="Vale até (opcional)">
              <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </Field>
            <Field label="Observações" wide>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} />
            </Field>
          </div>
          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Salvar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ActiveToggle({ rule }: { rule: CommissionRule }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const r = await setCommissionRuleActive(rule.id, !rule.isActive);
          setBusy(false);
          if (!r.ok) return setError(r.error);
          router.refresh();
        }}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
        {rule.isActive ? "Desativar" : "Reativar"}
      </Button>
      {error ? <span className="w-full text-[11px] text-destructive">{error}</span> : null}
    </>
  );
}

/**
 * Regras de comissão (Etapa 4c). Começam vazias. Regra não é apagada:
 * desativar tira do cálculo e o histórico continua.
 */
export function CommissionRulesView({ rules, team, today, canWrite }: { rules: CommissionRule[]; team: TeamMember[]; today: string; canWrite: boolean }) {
  const names = Object.fromEntries(team.map((t) => [t.id, t.fullName || "Sem nome"]));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-body-sm text-card-beige-muted-foreground">
          Quando mais de uma regra serve para a mesma operação, vale a <b>mais específica</b>: pessoa, depois perfil, depois toda a equipe;
          tipo de operação definido antes de “qualquer”; e, empatando, a de início mais recente.
        </p>
        {canWrite ? <RuleDialog team={team} today={today} /> : null}
      </div>

      {rules.length === 0 ? (
        <section className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body font-semibold text-foreground">Nenhuma regra de comissão ainda.</p>
          <p className="mt-1 text-body-sm text-card-beige-muted-foreground">
            Sem regra, nenhuma comissão é calculada. Crie a primeira com o botão <b>Nova regra</b>.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {rules.map((r, i) => (
            <motion.article
              key={r.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: i * 0.04 }}
              className={`card-premium rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 ${r.isActive ? "" : "opacity-60"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-bold text-foreground">{r.name}</h3>
                  <p className="text-[11px] text-card-beige-muted-foreground">
                    {ruleTargetLabel(r, names)} · {r.operationType ? OPERATION_LABEL[r.operationType] : "Qualquer operação"}
                  </p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${r.isActive ? "bg-primary/15 text-foreground" : "bg-muted text-card-beige-muted-foreground"}`}>
                  {r.isActive ? "Ativa" : "Inativa"}
                </span>
              </div>
              <p className="mt-3 text-h2 font-bold tabular-nums text-foreground">{ruleValueLabel(r)}</p>
              <p className="mt-1 text-[11px] text-card-beige-muted-foreground">
                Vale de {formatDate(r.validFrom)} {r.validUntil ? `até ${formatDate(r.validUntil)}` : "em diante"}
              </p>
              {r.notes ? <p className="mt-2 text-xs text-card-beige-muted-foreground">{r.notes}</p> : null}
              {canWrite ? (
                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border pt-2">
                  <RuleDialog rule={r} team={team} today={today} />
                  <ActiveToggle rule={r} />
                </div>
              ) : null}
            </motion.article>
          ))}
        </div>
      )}
    </div>
  );
}
