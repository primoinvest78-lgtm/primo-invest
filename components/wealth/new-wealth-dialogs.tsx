"use client";

import { Loader2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createAccount, createGoal, createHolding, createLiability } from "@/lib/actions/wealth-create";
import { formatCurrencyBRL } from "@/lib/utils/format";

/**
 * Cadastro manual no Patrimônio: Nova conta, Nova posição, Novo passivo e
 * Nova meta. Botão verde grande no topo de cada página, como os demais
 * botões de cadastro do sistema.
 */

type ClientOpt = { id: string; fullName: string };
const NONE = "none";

const ACCOUNT_TYPES: [string, string][] = [
  ["corrente", "Conta corrente"],
  ["poupança", "Poupança"],
  ["investimento", "Conta de investimento"],
  ["previdência", "Previdência"],
  ["outro", "Outro"],
];
const PRODUCT_TYPES = ["Renda Fixa", "Renda Variável", "Fundos", "Previdência", "Saldo em conta", "Outro"];
const LIABILITY_TYPES: [string, string][] = [
  ["financiamento", "Financiamento"],
  ["empréstimo", "Empréstimo"],
  ["cartão de crédito", "Cartão de crédito"],
  ["consórcio", "Consórcio"],
  ["outro", "Outro"],
];
const GOAL_TYPES: [string, string][] = [
  ["aposentadoria", "Aposentadoria"],
  ["reserva de emergência", "Reserva de emergência"],
  ["compra de bem", "Compra de bem"],
  ["educação", "Educação"],
  ["viagem", "Viagem"],
  ["outro", "Outro"],
];

function num(v: string): number | null {
  const s = v.trim();
  if (!s) return null;
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "space-y-1 sm:col-span-2" : "space-y-1"}>
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function Choice({ value, onChange, options, empty }: { value: string; onChange: (v: string) => void; options: [string, string][]; empty?: string }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(String(v ?? NONE))}>
      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {empty ? <SelectItem value={NONE}>{empty}</SelectItem> : null}
        {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Moldura comum: botão verde, janela, erro e botões de salvar. */
function Shell({
  label,
  title,
  hint,
  open,
  setOpen,
  saving,
  error,
  onSubmit,
  submitLabel,
  children,
}: {
  label: string;
  title: string;
  hint?: string;
  open: boolean;
  setOpen: (o: boolean) => void;
  saving: boolean;
  error: string | null;
  onSubmit: (e: FormEvent) => void;
  submitLabel: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="h-10 gap-2 rounded-xl px-4 font-bold shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5" />}>
        <Plus className="h-4 w-4" /> {label}
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {hint ? <p className="text-xs text-card-beige-muted-foreground">{hint}</p> : null}
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {submitLabel}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function useForm() {
  const router = useRouter();
  const [open, setOpenState] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setOpen = (o: boolean) => {
    setOpenState(o);
    setError(null);
  };
  return { router, open, setOpen, saving, setSaving, error, setError };
}

function ClientChoice({ clients, value, onChange }: { clients: ClientOpt[]; value: string; onChange: (v: string) => void }) {
  return <Choice value={value} onChange={onChange} options={clients.map((c) => [c.id, c.fullName])} empty="Sem cliente vinculado" />;
}

/* ── Nova conta ─────────────────────────────────────────────────────── */
export function NewAccountDialog({ clients }: { clients: ClientOpt[] }) {
  const f = useForm();
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [type, setType] = useState("corrente");
  const [clientId, setClientId] = useState(NONE);

  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setSaving(true);
    const r = await createAccount({ accountName: name, institutionName: institution, accountType: type, currency: "BRL", clientId: clientId === NONE ? null : clientId });
    f.setSaving(false);
    if (!r.ok) return f.setError(r.error);
    f.setOpen(false);
    f.router.push(`/patrimonio/contas/${r.id}`);
  }

  return (
    <Shell label="Nova conta" title="Nova conta" hint="Depois de criar, inclua o saldo ou os investimentos em “Nova posição”, na página da conta." open={f.open} setOpen={f.setOpen} saving={f.saving} error={f.error} onSubmit={submit} submitLabel="Cadastrar conta">
      <Field label="Nome da conta *" wide><Input id="nova-conta-nome" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} placeholder="Ex.: Conta investimentos" /></Field>
      <Field label="Instituição *"><Input id="nova-conta-instituicao" value={institution} onChange={(e) => setInstitution(e.target.value)} required minLength={2} maxLength={120} /></Field>
      <Field label="Tipo *"><Choice value={type} onChange={setType} options={ACCOUNT_TYPES} /></Field>
      <Field label="Titular (cliente)" wide><ClientChoice clients={clients} value={clientId} onChange={setClientId} /></Field>
    </Shell>
  );
}

/* ── Nova posição (investimento ou saldo da conta) ──────────────────── */
export function NewHoldingDialog({
  accounts,
  products,
  fixedAccountId,
}: {
  accounts: { id: string; label: string }[];
  products: { id: string; label: string }[];
  /** Na página de uma conta, a conta já vem escolhida. */
  fixedAccountId?: string;
}) {
  const f = useForm();
  const [accountId, setAccountId] = useState(fixedAccountId ?? NONE);
  const [productId, setProductId] = useState(NONE);
  const [prodName, setProdName] = useState("");
  const [prodType, setProdType] = useState("Renda Fixa");
  const [prodInstitution, setProdInstitution] = useState("");
  const [quantity, setQuantity] = useState("");
  const [avgPrice, setAvgPrice] = useState("");
  const [curPrice, setCurPrice] = useState("");
  const [valuation, setValuation] = useState("");
  const [asOf, setAsOf] = useState("");

  const q = num(quantity);
  const cp = num(curPrice);
  const suggested = q !== null && cp !== null && Number.isFinite(q) && Number.isFinite(cp) ? Math.round(q * cp * 100) / 100 : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setError(null);
    if (accountId === NONE) return f.setError("Escolha a conta.");
    const val = valuation.trim() ? num(valuation) : suggested;
    if (val === null || !Number.isFinite(val)) return f.setError("Informe o valor atual (ou quantidade e preço atual).");
    const values = [q, num(avgPrice), cp];
    if (values.some((v) => v !== null && !Number.isFinite(v))) return f.setError("Confira quantidade e preços.");
    f.setSaving(true);
    const r = await createHolding({
      accountId,
      productId: productId === NONE ? null : productId,
      newProduct: productId === NONE ? { name: prodName, productType: prodType, institutionName: prodInstitution } : null,
      quantity: q,
      averagePrice: num(avgPrice),
      currentPrice: cp,
      valuation: val,
      asOfDate: asOf || null,
    });
    f.setSaving(false);
    if (!r.ok) return f.setError(r.error);
    f.setOpen(false);
    f.router.refresh();
  }

  return (
    <Shell label="Nova posição" title="Nova posição" hint="Um investimento da conta ou o saldo de uma conta corrente (use o tipo “Saldo em conta”). O saldo da conta é a soma das posições." open={f.open} setOpen={f.setOpen} saving={f.saving} error={f.error} onSubmit={submit} submitLabel="Cadastrar posição">
      {fixedAccountId ? null : (
        <Field label="Conta *" wide><Choice value={accountId} onChange={setAccountId} options={accounts.map((a) => [a.id, a.label])} empty="Escolha a conta" /></Field>
      )}
      <Field label="Produto *" wide><Choice value={productId} onChange={setProductId} options={products.map((p) => [p.id, p.label])} empty="Produto novo (preencher abaixo)" /></Field>
      {productId === NONE ? (
        <>
          <Field label="Nome do produto *" wide><Input id="posicao-produto" value={prodName} onChange={(e) => setProdName(e.target.value)} maxLength={160} placeholder="Ex.: CDB 110% do CDI" /></Field>
          <Field label="Tipo do produto *"><Choice value={prodType} onChange={setProdType} options={PRODUCT_TYPES.map((t) => [t, t])} /></Field>
          <Field label="Emissor / gestor"><Input id="posicao-emissor" value={prodInstitution} onChange={(e) => setProdInstitution(e.target.value)} maxLength={120} placeholder="Opcional" /></Field>
        </>
      ) : null}
      <Field label="Quantidade"><Input id="posicao-qtd" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Opcional" /></Field>
      <Field label="Preço médio (R$)"><Input id="posicao-pm" inputMode="decimal" value={avgPrice} onChange={(e) => setAvgPrice(e.target.value)} placeholder="Opcional" /></Field>
      <Field label="Preço atual (R$)"><Input id="posicao-pa" inputMode="decimal" value={curPrice} onChange={(e) => setCurPrice(e.target.value)} placeholder="Opcional" /></Field>
      <Field label="Valor atual (R$) *">
        <Input id="posicao-valor" inputMode="decimal" value={valuation} onChange={(e) => setValuation(e.target.value)} placeholder={suggested !== null ? formatCurrencyBRL(suggested) : "0,00"} />
      </Field>
      <Field label="Data de referência"><Input id="posicao-data" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} /></Field>
      <p className="text-[11px] text-card-beige-muted-foreground sm:col-span-2">
        Sem valor atual, o sistema usa quantidade × preço atual. Sem data, vale a data de hoje.
      </p>
    </Shell>
  );
}

/* ── Novo passivo ───────────────────────────────────────────────────── */
export function NewLiabilityDialog({ clients }: { clients: ClientOpt[] }) {
  const f = useForm();
  const [name, setName] = useState("");
  const [type, setType] = useState("financiamento");
  const [outstanding, setOutstanding] = useState("");
  const [monthly, setMonthly] = useState("");
  const [rate, setRate] = useState("");
  const [maturity, setMaturity] = useState("");
  const [clientId, setClientId] = useState(NONE);

  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setError(null);
    const out = num(outstanding);
    if (out === null || !Number.isFinite(out)) return f.setError("Informe o saldo devedor.");
    const m = num(monthly);
    const r0 = num(rate);
    if ((m !== null && !Number.isFinite(m)) || (r0 !== null && !Number.isFinite(r0))) return f.setError("Confira parcela e taxa.");
    f.setSaving(true);
    const r = await createLiability({ name, liabilityType: type, outstandingAmount: out, interestRate: r0, monthlyPayment: m, maturityDate: maturity || null, currency: "BRL", clientId: clientId === NONE ? null : clientId });
    f.setSaving(false);
    if (!r.ok) return f.setError(r.error);
    f.setOpen(false);
    f.router.push(`/patrimonio/passivos/${r.id}`);
  }

  return (
    <Shell label="Novo passivo" title="Novo passivo" hint="Dívida do cliente (financiamento, empréstimo…). Reduz o patrimônio líquido." open={f.open} setOpen={f.setOpen} saving={f.saving} error={f.error} onSubmit={submit} submitLabel="Cadastrar passivo">
      <Field label="Descrição *" wide><Input id="passivo-nome" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={160} placeholder="Ex.: Financiamento do apartamento" /></Field>
      <Field label="Tipo"><Choice value={type} onChange={setType} options={LIABILITY_TYPES} /></Field>
      <Field label="Saldo devedor (R$) *"><Input id="passivo-saldo" inputMode="decimal" value={outstanding} onChange={(e) => setOutstanding(e.target.value)} required placeholder="0,00" /></Field>
      <Field label="Parcela mensal (R$)"><Input id="passivo-parcela" inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="Opcional" /></Field>
      <Field label="Taxa de juros (% ao mês)"><Input id="passivo-taxa" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Opcional" /></Field>
      <Field label="Vencimento final"><Input id="passivo-venc" type="date" value={maturity} onChange={(e) => setMaturity(e.target.value)} /></Field>
      <Field label="Titular (cliente)"><ClientChoice clients={clients} value={clientId} onChange={setClientId} /></Field>
    </Shell>
  );
}

/* ── Nova meta ──────────────────────────────────────────────────────── */
export function NewGoalDialog({ clients }: { clients: ClientOpt[] }) {
  const f = useForm();
  const [name, setName] = useState("");
  const [type, setType] = useState("aposentadoria");
  const [target, setTarget] = useState("");
  const [current, setCurrent] = useState("");
  const [date, setDate] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");
  const [clientId, setClientId] = useState(NONE);

  async function submit(e: FormEvent) {
    e.preventDefault();
    f.setError(null);
    const t = num(target);
    const c = current.trim() ? num(current) : 0;
    if (t === null || !Number.isFinite(t)) return f.setError("Informe o valor objetivo.");
    if (c === null || !Number.isFinite(c)) return f.setError("Valor atual inválido.");
    f.setSaving(true);
    const r = await createGoal({ name, goalType: type, targetAmount: t, currentAmount: c, targetDate: date || null, priority, clientId: clientId === NONE ? null : clientId });
    f.setSaving(false);
    if (!r.ok) return f.setError(r.error);
    f.setOpen(false);
    f.router.push(`/patrimonio/metas/${r.id}`);
  }

  return (
    <Shell label="Nova meta" title="Nova meta financeira" open={f.open} setOpen={f.setOpen} saving={f.saving} error={f.error} onSubmit={submit} submitLabel="Cadastrar meta">
      <Field label="Nome da meta *" wide><Input id="meta-nome" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={160} placeholder="Ex.: Aposentadoria aos 60" /></Field>
      <Field label="Tipo"><Choice value={type} onChange={setType} options={GOAL_TYPES} /></Field>
      <Field label="Prioridade"><Choice value={priority} onChange={(v) => setPriority(v as "low" | "normal" | "high")} options={[["low", "Baixa"], ["normal", "Normal"], ["high", "Alta"]]} /></Field>
      <Field label="Valor objetivo (R$) *"><Input id="meta-objetivo" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} required placeholder="0,00" /></Field>
      <Field label="Valor já acumulado (R$)"><Input id="meta-atual" inputMode="decimal" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="0,00" /></Field>
      <Field label="Prazo"><Input id="meta-prazo" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Cliente"><ClientChoice clients={clients} value={clientId} onChange={setClientId} /></Field>
    </Shell>
  );
}
