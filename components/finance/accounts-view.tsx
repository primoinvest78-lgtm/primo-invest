"use client";

import { ArrowLeftRight, Landmark, ListChecks, Loader2, Pencil, Plus } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorBox, Field, parseMoney } from "@/components/finance/entry-dialogs";
import { createFinanceTransfer, reverseFinanceTransfer, saveFinanceAccount } from "@/lib/actions/finance";
import { reportActionError } from "@/lib/utils/action-error";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import { accountBalance, ACCOUNT_KIND_LABEL, monthKey, type FinanceAccount, type FinanceMovement } from "@/lib/utils/finance";

function AccountDialog({ account, today }: { account?: FinanceAccount; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(account?.name ?? "");
  const [kind, setKind] = useState<FinanceAccount["kind"]>(account?.kind ?? "bank");
  const [bankName, setBankName] = useState(account?.bankName ?? "");
  const [opening, setOpening] = useState(account ? String(account.openingBalance) : "0");
  const [openingDate, setOpeningDate] = useState(account?.openingDate ?? today);
  const [active, setActive] = useState(account?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const r = await saveFinanceAccount({
      id: account?.id,
      name,
      kind,
      bankName,
      openingBalance: parseMoney(opening),
      openingDate,
      isActive: active,
    });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(n) => { setOpen(n); setError(null); }}>
      {account ? (
        <DialogTrigger render={<Button variant="ghost" size="sm" aria-label="Editar conta" />}>
          <Pencil className="h-3.5 w-3.5" /> Editar
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button className="h-10 gap-2 rounded-xl px-4 font-bold shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
          <Plus className="h-4 w-4" /> Nova conta
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{account ? "Editar conta" : "Nova conta da Primo Invest"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Nome *</label>
            <Input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} placeholder="Ex.: Conta movimento" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Tipo</label>
              <Select value={kind} onValueChange={(v) => setKind((v as FinanceAccount["kind"]) ?? "bank")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(ACCOUNT_KIND_LABEL) as FinanceAccount["kind"][]).map((k) => <SelectItem key={k} value={k}>{ACCOUNT_KIND_LABEL[k]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Banco</label>
              <Input id="acc-bank" value={bankName} onChange={(e) => setBankName(e.target.value)} maxLength={120} />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Saldo inicial (R$)</label>
              <Input id="acc-opening" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Saldo em</label>
              <Input id="acc-opening-date" type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} required />
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
            Conta ativa (contas inativas somem das escolhas, mas o histórico fica)
          </label>
          <p className="text-[11px] text-card-beige-muted-foreground">
            O saldo de hoje é o saldo inicial mais os pagamentos, recebimentos e transferências desta conta a partir da data do saldo inicial.
            Nenhuma movimentação pode ter data anterior ao saldo inicial.
          </p>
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

function TransferDialog({ accounts, today }: { accounts: FinanceAccount[]; today: string }) {
  const router = useRouter();
  const active = accounts.filter((a) => a.isActive);
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(active[0]?.id ?? "");
  const [to, setTo] = useState(active[1]?.id ?? "");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!from || !to || from === to) return setError("Escolha duas contas diferentes.");
    setSaving(true);
    try {
      const r = await createFinanceTransfer({ fromAccountId: from, toAccountId: to, date, amount: parseMoney(amount), notes });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      setAmount("");
      setNotes("");
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível transferir.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(n) => { setOpen(n); setError(null); }}>
      <DialogTrigger render={<Button variant="outline" className="h-10 gap-2 rounded-xl px-4 font-bold" disabled={active.length < 2} />}>
        <ArrowLeftRight className="h-4 w-4" /> Transferir entre contas
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Transferência entre contas da Primo Invest</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">
            O dinheiro sai de uma conta e entra na outra. Não é receita nem despesa: o resultado da empresa não muda.
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Sai de *">
              <Select value={from} onValueChange={(v) => setFrom(String(v ?? ""))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{active.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Entra em *">
              <Select value={to} onValueChange={(v) => setTo(String(v ?? ""))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{active.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Data *"><Input id="tr-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
            <Field label="Valor (R$) *"><Input id="tr-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="0,00" /></Field>
          </div>
          <Field label="Observação"><Input id="tr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} /></Field>
          <ErrorBox error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Transferir</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReverseTransferDialog({ groupId, label }: { groupId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const r = await reverseFinanceTransfer({ groupId, reason });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível estornar.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(n) => { setOpen(n); setError(null); }}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="h-7 text-destructive" />}>Estornar</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Estornar transferência</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">{label}</p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <p className="text-body-sm text-foreground">Os dois lados são desfeitos juntos: o valor volta para a conta de origem. A transferência continua no histórico, marcada como estornada.</p>
          <Field label="Motivo * (mínimo 10 caracteres)">
            <Input id="tr-reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={10} />
          </Field>
          <ErrorBox error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Voltar</Button>
            <Button type="submit" variant="destructive" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Estornar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Conferência com o extrato (item 10): digite o saldo que o banco mostra
 * numa data e veja a diferença para o saldo do sistema. Não grava nada —
 * se houver diferença, a lista ajuda a achar o que falta registrar.
 * (Não existe integração automática com bancos.)
 */
function ReconcileDialog({ account, movements, today }: { account: FinanceAccount; movements: FinanceMovement[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [bank, setBank] = useState("");
  const system = accountBalance(account, movements, date);
  const bankValue = parseMoney(bank);
  const hasBank = bank.trim() !== "" && Number.isFinite(bankValue);
  const diff = hasBank ? Math.round((bankValue - system) * 100) / 100 : 0;
  const recent = movements
    .filter((m) => m.accountId === account.id && m.status === "active" && m.movedOn <= date)
    .sort((a, b) => b.movedOn.localeCompare(a.movedOn) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 15);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
        <ListChecks className="h-3.5 w-3.5" /> Conferir com o extrato
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Conferir {account.name} com o extrato</DialogTitle>
          <p className="text-xs text-card-beige-muted-foreground">Digite o saldo que o banco mostra no fim do dia escolhido. Nada é gravado: é só a conferência.</p>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data do extrato">
              <Input id={`rec-date-${account.id}`} type="date" value={date} onChange={(e) => setDate(e.target.value || today)} />
            </Field>
            <Field label="Saldo no extrato (R$)">
              <Input id={`rec-bank-${account.id}`} inputMode="decimal" value={bank} onChange={(e) => setBank(e.target.value)} placeholder="0,00" />
            </Field>
          </div>
          <dl className="space-y-1 rounded-xl bg-muted/40 p-3 text-sm">
            <div className="flex justify-between gap-2"><dt>Saldo no sistema em {formatDate(date)}</dt><dd className="font-semibold tabular-nums">{formatCurrencyBRL(system)}</dd></div>
            <div className="flex justify-between gap-2"><dt>Saldo no extrato</dt><dd className="font-semibold tabular-nums">{hasBank ? formatCurrencyBRL(bankValue) : "—"}</dd></div>
            <div className="flex justify-between gap-2 border-t border-border pt-1">
              <dt className="font-bold">Diferença</dt>
              <dd className={`font-bold tabular-nums ${!hasBank ? "" : diff === 0 ? "text-success" : "text-destructive"}`}>{hasBank ? formatCurrencyBRL(diff) : "—"}</dd>
            </div>
          </dl>
          {hasBank ? (
            diff === 0 ? (
              <p className="rounded-xl bg-success/15 px-3 py-2 text-sm font-semibold text-success">Conferido: o sistema bate com o extrato.</p>
            ) : (
              <p className="rounded-xl bg-warning/15 px-3 py-2 text-[13px] text-foreground">
                {diff > 0
                  ? `O banco tem ${formatCurrencyBRL(diff)} a mais: provavelmente falta registrar um recebimento (ou um pagamento foi registrado com valor maior).`
                  : `O banco tem ${formatCurrencyBRL(-diff)} a menos: provavelmente falta registrar um pagamento ou tarifa (ou um recebimento foi registrado a mais).`}{" "}
                Compare com as últimas movimentações abaixo.
              </p>
            )
          ) : null}
          <div>
            <p className="text-[11px] font-bold uppercase text-card-beige-muted-foreground">Últimas movimentações até {formatDate(date)}</p>
            {recent.length === 0 ? (
              <p className="mt-1 text-xs text-card-beige-muted-foreground">Nenhuma movimentação nesta conta.</p>
            ) : (
              <ul className="mt-1 divide-y divide-border/60 text-[13px]">
                {recent.map((m) => (
                  <li key={m.id} className="flex justify-between gap-2 py-1">
                    <span className="min-w-0 break-words">{formatDate(m.movedOn)} · {m.description}</span>
                    <span className={`shrink-0 tabular-nums ${m.direction === "in" ? "text-success" : "text-destructive"}`}>
                      {m.direction === "in" ? "+" : "−"} {formatCurrencyBRL(m.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Contas da Primo Invest: banco, caixa e aplicações, com saldo de hoje, entradas e saídas do mês e transferências. */
export function AccountsView({
  accounts,
  movements,
  today,
  canWrite,
}: {
  accounts: FinanceAccount[];
  movements: FinanceMovement[];
  today: string;
  canWrite: boolean;
}) {
  const month = monthKey(today);
  const total = accounts.filter((a) => a.isActive).reduce((s, a) => s + accountBalance(a, movements, today), 0);
  const transfers = useMemo(() => {
    const groups = new Map<string, { out?: FinanceMovement; in?: FinanceMovement }>();
    for (const m of movements) {
      if (m.kind !== "transfer" || !m.transferGroupId) continue;
      const g = groups.get(m.transferGroupId) ?? {};
      g[m.direction] = m;
      groups.set(m.transferGroupId, g);
    }
    return [...groups.entries()]
      .filter(([, g]) => g.out && g.in)
      .map(([id, g]) => ({ id, out: g.out!, in: g.in! }))
      .sort((a, b) => b.out.movedOn.localeCompare(a.out.movedOn))
      .slice(0, 20);
  }, [movements]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-card-beige-muted-foreground">
          Saldo total das contas ativas hoje: <strong className={total >= 0 ? "text-foreground" : "text-destructive"}>{formatCurrencyBRL(total)}</strong>
        </p>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <TransferDialog accounts={accounts} today={today} />
            <AccountDialog today={today} />
          </div>
        ) : null}
      </div>
      {accounts.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center text-body-sm text-card-beige-muted-foreground">
          Nenhuma conta cadastrada.{canWrite ? " Cadastre a primeira conta (banco ou caixa) com o saldo inicial." : ""}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((a, i) => {
            const balance = accountBalance(a, movements, today);
            const mine = movements.filter((m) => m.accountId === a.id && m.status === "active" && monthKey(m.movedOn) === month);
            const inflow = mine.filter((m) => m.direction === "in").reduce((s, m) => s + m.amount, 0);
            const outflow = mine.filter((m) => m.direction === "out").reduce((s, m) => s + m.amount, 0);
            return (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.04 }}
                className={`card-premium rounded-2xl p-5 transition-all duration-200 hover:-translate-y-0.5 ${a.isActive ? "" : "opacity-60"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-bold text-foreground"><Landmark className="h-4 w-4 text-primary" /> {a.name}</p>
                    <p className="mt-0.5 text-xs text-card-beige-muted-foreground">
                      {ACCOUNT_KIND_LABEL[a.kind]}{a.bankName ? ` · ${a.bankName}` : ""}{a.isActive ? "" : " · inativa"}{a.isSample ? " · exemplo" : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    <ReconcileDialog account={a} movements={movements} today={today} />
                    {canWrite ? <AccountDialog account={a} today={today} /> : null}
                  </div>
                </div>
                <p className={`mt-3 text-2xl font-bold tabular-nums ${balance >= 0 ? "text-foreground" : "text-destructive"}`}>
                  <AnimatedNumber value={formatCurrencyBRL(balance)} />
                </p>
                <p className="text-[11px] text-card-beige-muted-foreground">
                  Saldo hoje · inicial {formatCurrencyBRL(a.openingBalance)} em {formatDate(a.openingDate)}
                </p>
                <p className="mt-2 text-[12px] text-card-beige-muted-foreground">
                  Este mês: <span className="font-semibold text-success">+ {formatCurrencyBRL(inflow)}</span> ·{" "}
                  <span className="font-semibold text-destructive">− {formatCurrencyBRL(outflow)}</span>
                </p>
              </motion.div>
            );
          })}
        </div>
      )}

      <section className="card-premium rounded-2xl p-5">
        <h3 className="text-sm font-bold text-foreground">Transferências entre contas</h3>
        <p className="text-[12px] text-card-beige-muted-foreground">Mexem no saldo de cada conta, mas não são receita nem despesa.</p>
        {transfers.length === 0 ? (
          <p className="mt-3 text-xs text-card-beige-muted-foreground">Nenhuma transferência registrada.</p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {transfers.map((t) => {
              const label = `${formatDate(t.out.movedOn)} · ${t.out.accountName} → ${t.in.accountName} · ${formatCurrencyBRL(t.out.amount)}`;
              return (
                <li key={t.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs ${t.out.status === "reversed" ? "opacity-70" : ""}`}>
                  <span>
                    <strong className={t.out.status === "reversed" ? "line-through" : "text-foreground"}>{label}</strong>
                    {t.out.notes ? ` · ${t.out.notes}` : ""}
                    {t.out.status === "reversed" ? <span className="block text-card-beige-muted-foreground">Estornada: {t.out.reverseReason}</span> : null}
                  </span>
                  {canWrite && t.out.status === "active" ? <ReverseTransferDialog groupId={t.id} label={label} /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
