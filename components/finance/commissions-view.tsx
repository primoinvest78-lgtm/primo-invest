"use client";

import { Ban, Calculator, CheckCircle2, CircleDollarSign, Clock, ExternalLink, Hourglass, Loader2, Users } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { approveCommission, calculateCommissions, cancelCommission } from "@/lib/actions/commissions";
import type { CommissionContract } from "@/lib/data/commissions";
import {
  commissionView,
  monthlyCommissions,
  summaryByMember,
  totalsByView,
  VIEW_LABEL,
  type Commission,
  type CommissionView,
} from "@/lib/utils/commissions";
import { lastMonths, monthLabel, type FinanceAccount } from "@/lib/utils/finance";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

import { Empty, KpiCard, kfmt, NAVY, Slicer, TICK, TOOLTIP, Visual } from "./finance-dashboard";

const NONE = "none";
const VIEW_TONE: Record<CommissionView, string> = {
  pending: "bg-warning/15 text-foreground",
  approved: "bg-accent/15 text-foreground",
  paid: "bg-success/15 text-foreground",
  reversed: "bg-destructive/12 text-foreground",
  cancelled: "bg-secondary/10 text-foreground/70",
};

function ApproveDialog({ c, accounts, today }: { c: Commission; accounts: FinanceAccount[]; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState(today);
  const [accountId, setAccountId] = useState(NONE);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const again = commissionView(c) === "reversed";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const r = await approveCommission({ id: c.id, dueDate: due, accountId: accountId === NONE ? null : accountId });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <CheckCircle2 className="h-3.5 w-3.5" /> {again ? "Aprovar de novo" : "Aprovar"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{again ? "Aprovar de novo" : "Aprovar comissão"}</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">
            {c.memberName} · {formatCurrencyBRL(c.amount)} · {c.contractLabel} ({c.clientName})
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <p className="text-body-sm text-card-beige-muted-foreground">
            Ao aprovar, entra no Financeiro uma <b>despesa “Comissões” em aberto</b>. O pagamento é registrado nesse lançamento, em Gestão Financeira → Contas a pagar.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Vencimento do pagamento *</label>
              <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Conta</label>
              <Select value={accountId} onValueChange={(v) => setAccountId(String(v ?? NONE))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Definir na baixa</SelectItem>
                  {accounts.filter((a) => a.isActive).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Voltar</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Aprovar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({ c }: { c: Commission }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const r = await cancelCommission({ id: c.id, reason });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger render={<Button variant="ghost" size="sm" aria-label="Cancelar comissão" />}>
        <Ban className="h-3.5 w-3.5" /> Cancelar
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancelar comissão</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">{c.memberName} · {formatCurrencyBRL(c.amount)} · {c.contractLabel}</p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <p className="text-body-sm text-card-beige-muted-foreground">
            A comissão fica no histórico como cancelada. Se já foi aprovada e o lançamento está em aberto, ele é cancelado junto.
            Depois de cancelar, <b>Calcular comissões</b> refaz a conta pela regra vigente.
          </p>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} required minLength={10} placeholder="Motivo (mínimo 10 caracteres)" />
          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Voltar</Button>
            <Button type="submit" variant="destructive" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Cancelar comissão</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CalculateButton({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-1 md:items-end">
      <Button
        className="h-10 gap-2 rounded-xl px-4 font-bold shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5"
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          const r = await calculateCommissions();
          setBusy(false);
          if (!r.ok) return setMsg(r.error);
          setMsg(r.count === 0 ? "Nenhuma comissão nova: nenhuma operação aguardando tem regra que sirva." : `${r.count} comissão(ões) nova(s) para aprovar.`);
          router.refresh();
        }}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calculator className="h-4 w-4" />} Calcular comissões
      </Button>
      {msg ? <span className="text-[11px] font-semibold text-secondary-foreground/85">{msg}</span> : null}
    </div>
  );
}

/**
 * Comissões da equipe (Etapa 4c): calcular → aprovar (vira despesa no
 * Financeiro) → pagar (baixa do lançamento). Nada é apagado.
 */
export function CommissionsView({
  commissions,
  accounts,
  waiting,
  withoutResponsible,
  rulesCount,
  today,
  canWrite,
}: {
  commissions: Commission[];
  accounts: FinanceAccount[];
  waiting: CommissionContract[];
  withoutResponsible: number;
  rulesCount: number;
  today: string;
  canWrite: boolean;
}) {
  const [view, setView] = useState<"open" | CommissionView | "all">("open");
  const [member, setMember] = useState<string>("all");

  const members = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of commissions) m.set(c.memberUserId, c.memberName);
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [commissions]);

  const scoped = member === "all" ? commissions : commissions.filter((c) => c.memberUserId === member);
  const totals = totalsByView(scoped);
  const months = lastMonths(today, 12);
  const series = monthlyCommissions(scoped, months).map((p) => ({ ...p, label: monthLabel(p.key) }));
  const byMember = summaryByMember(scoped);
  const list = scoped.filter((c) => {
    const v = commissionView(c);
    if (view === "all") return true;
    if (view === "open") return v === "pending" || v === "approved" || v === "reversed";
    return v === view;
  });
  const paidThisYear = scoped
    .filter((c) => commissionView(c) === "paid" && (c.entrySettledOn ?? "").startsWith(today.slice(0, 4)))
    .reduce((s, c) => s + c.amount, 0);

  return (
    <div className="space-y-5">
      <section className="block-navy-3d grid grid-cols-1 gap-4 rounded-2xl p-4 md:grid-cols-[1fr_1fr_auto] md:items-end md:p-5">
        <Slicer
          label="Situação"
          value={view}
          options={[
            { value: "open", label: "Em andamento" },
            { value: "pending", label: "A aprovar" },
            { value: "approved", label: "A pagar" },
            { value: "paid", label: "Pagas" },
            { value: "cancelled", label: "Canceladas" },
            { value: "all", label: "Todas" },
          ]}
          onChange={(v) => setView(v as typeof view)}
        />
        <Slicer label="Pessoa" value={member} options={[{ value: "all", label: "Todas" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} onChange={setMember} />
        {canWrite ? <CalculateButton disabled={rulesCount === 0} /> : null}
      </section>

      {rulesCount === 0 ? (
        <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-body-sm text-foreground">
          Ainda não há regra de comissão — nada é calculado. Crie as regras em{" "}
          <Link href="/financeiro/comissoes/regras" className="font-semibold text-accent hover:underline">Regras de comissão</Link>.
        </p>
      ) : null}
      {withoutResponsible > 0 ? (
        <p className="rounded-xl border border-border bg-card px-3 py-2 text-body-sm text-card-beige-muted-foreground">
          {withoutResponsible} operação(ões) de carta sem <b>responsável</b> não geram comissão. Defina o responsável na ficha da carta
          (Cartas de Crédito → Carteira → Editar contrato).
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard index={0} label="A aprovar" value={totals.pending} icon={Hourglass} tone="warning" />
        <KpiCard index={1} label="Aprovadas — a pagar" value={totals.approved} icon={Clock} />
        <KpiCard index={2} label={`Pagas em ${today.slice(0, 4)}`} value={paidThisYear} icon={CircleDollarSign} tone="income" />
        <KpiCard index={3} label="Estornadas — revisar" value={totals.reversed} icon={Ban} tone={totals.reversed ? "expense" : undefined} />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.2 }}
          className="card-premium relative overflow-hidden rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5"
        >
          <span className="absolute inset-x-0 top-0 h-1 bg-primary/70" aria-hidden />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-card-beige-muted-foreground">Operações aguardando cálculo</p>
            <Users className="h-4 w-4 shrink-0 text-primary" />
          </div>
          <p className="mt-2 text-[22px] font-bold tabular-nums leading-tight text-foreground">{waiting.length}</p>
          <p className="mt-1 text-[11px] text-card-beige-muted-foreground">com responsável e sem comissão</p>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Visual index={0} className="xl:col-span-2" title="Comissões por mês da operação" subtitle="Últimos 12 meses · a aprovar, a pagar e pagas">
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} width={48} tickFormatter={kfmt} />
                <Tooltip contentStyle={TOOLTIP} formatter={(v, n) => [formatCurrencyBRL(Number(v)), n === "pending" ? "A aprovar" : n === "approved" ? "A pagar" : "Pagas"]} />
                <Legend formatter={(v) => (v === "pending" ? "A aprovar" : v === "approved" ? "A pagar" : "Pagas")} wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="paid" stackId="a" fill="#16a97d" maxBarSize={28} />
                <Bar dataKey="approved" stackId="a" fill="var(--accent)" maxBarSize={28} />
                <Bar dataKey="pending" stackId="a" fill="var(--warning)" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Visual>
        <Visual index={1} title="Por pessoa" subtitle="Total sem canceladas e estornadas">
          {byMember.length === 0 ? (
            <Empty text="Nenhuma comissão calculada ainda." />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byMember.map((m) => ({ name: m.memberName, total: m.pending + m.approved + m.paid }))} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
                  <XAxis type="number" tickLine={false} axisLine={false} tick={TICK} tickFormatter={kfmt} />
                  <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={110} tick={{ ...TICK, fontSize: 12 }} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v) => [formatCurrencyBRL(Number(v)), "Total"]} />
                  <Bar dataKey="total" fill={NAVY} radius={[0, 6, 6, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Visual>
      </div>

      <Visual index={2} title="Comissões" subtitle={`${list.length} na lista`}>
        {list.length === 0 ? (
          <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">Nenhuma comissão nesta situação.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                  <th className="py-2 pr-3">Operação</th>
                  <th className="py-2 pr-3">Pessoa</th>
                  <th className="py-2 pr-3">Regra</th>
                  <th className="py-2 pr-3 text-right">Base</th>
                  <th className="py-2 pr-3 text-right">Comissão</th>
                  <th className="py-2 pr-3">Situação</th>
                  <th className="py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => {
                  const v = commissionView(c);
                  return (
                    <tr key={c.id} className="border-b border-border/60 align-top transition-colors hover:bg-primary/5">
                      <td className="py-2 pr-3">
                        <Link href={`/cartas-de-credito/carteira/${c.contractId}`} className="block font-semibold text-foreground hover:underline">{c.contractLabel}</Link>
                        <span className="block text-[11px] text-card-beige-muted-foreground">{c.clientName} · {formatDate(c.referenceDate)}</span>
                      </td>
                      <td className="py-2 pr-3 font-semibold">{c.memberName}</td>
                      <td className="py-2 pr-3 text-xs text-card-beige-muted-foreground">
                        {c.ruleName}
                        <span className="block">{c.calcType === "percent" ? `${(c.percent ?? 0).toLocaleString("pt-BR")}%` : "valor fixo"}</span>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-card-beige-muted-foreground">{formatCurrencyBRL(c.baseAmount)}</td>
                      <td className="py-2 pr-3 text-right font-bold tabular-nums">{formatCurrencyBRL(c.amount)}</td>
                      <td className="py-2 pr-3">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${VIEW_TONE[v]}`}>{VIEW_LABEL[v]}</span>
                        {v === "approved" && c.entryDueDate ? <span className="block text-[11px] text-card-beige-muted-foreground">vence {formatDate(c.entryDueDate)}</span> : null}
                        {v === "paid" && c.entrySettledOn ? <span className="block text-[11px] text-card-beige-muted-foreground">paga em {formatDate(c.entrySettledOn)}</span> : null}
                        {v === "cancelled" && c.cancelReason ? <span className="block max-w-[220px] text-[11px] text-card-beige-muted-foreground">{c.cancelReason}</span> : null}
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          {canWrite && (v === "pending" || v === "reversed") ? <ApproveDialog c={c} accounts={accounts} today={today} /> : null}
                          {v === "approved" || v === "paid" ? (
                            <Link href={c.financeEntryId ? `/financeiro/lancamentos?id=${c.financeEntryId}` : "/financeiro/contas-a-pagar"} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-accent hover:underline">
                              <ExternalLink className="h-3.5 w-3.5" /> {v === "approved" ? "Pagar no Financeiro" : "Ver lançamento"}
                            </Link>
                          ) : null}
                          {canWrite && v !== "cancelled" && v !== "paid" ? <CancelDialog c={c} /> : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Visual>
    </div>
  );
}
