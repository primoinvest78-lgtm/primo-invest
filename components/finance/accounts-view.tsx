"use client";

import { Landmark, Loader2, Pencil, Plus } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveFinanceAccount } from "@/lib/actions/finance";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import { accountBalance, ACCOUNT_KIND_LABEL, type FinanceAccount, type FinanceEntry } from "@/lib/utils/finance";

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
      openingBalance: Number(opening.replace(",", ".")),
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
            O saldo de hoje é o saldo inicial mais os pagamentos e recebimentos baixados nesta conta a partir da data do saldo inicial.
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

/** Contas da Primo Invest (Etapa 4a): banco, caixa e aplicações, com saldo de hoje. */
export function AccountsView({ accounts, entries, today, canWrite }: { accounts: FinanceAccount[]; entries: FinanceEntry[]; today: string; canWrite: boolean }) {
  return (
    <div className="space-y-4">
      {canWrite ? <div className="flex justify-end"><AccountDialog today={today} /></div> : null}
      {accounts.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center text-body-sm text-card-beige-muted-foreground">
          Nenhuma conta cadastrada.{canWrite ? " Cadastre a primeira conta (banco ou caixa) com o saldo inicial." : ""}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((a, i) => {
            const balance = accountBalance(a, entries, today);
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
                      {ACCOUNT_KIND_LABEL[a.kind]}{a.bankName ? ` · ${a.bankName}` : ""}{a.isActive ? "" : " · inativa"}
                    </p>
                  </div>
                  {canWrite ? <AccountDialog account={a} today={today} /> : null}
                </div>
                <p className={`mt-3 text-2xl font-bold tabular-nums ${balance >= 0 ? "text-foreground" : "text-destructive"}`}>
                  <AnimatedNumber value={formatCurrencyBRL(balance)} />
                </p>
                <p className="text-[11px] text-card-beige-muted-foreground">
                  Saldo hoje · inicial {formatCurrencyBRL(a.openingBalance)} em {formatDate(a.openingDate)}
                </p>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
