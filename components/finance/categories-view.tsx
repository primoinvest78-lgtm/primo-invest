"use client";

import { Loader2, Plus } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveFinanceCategory, saveFinanceCostCenter } from "@/lib/actions/finance";
import { reportActionError } from "@/lib/utils/action-error";
import { NATURE_LABEL, type FinanceCategory, type FinanceCostCenter, type FinanceKind, type FinanceNature } from "@/lib/utils/finance";

const NONE = "none";

function useSaver() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (!r.ok) return setError(r.error);
      after?.();
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function CategoryRow({ c, canWrite }: { c: FinanceCategory; canWrite: boolean }) {
  const [name, setName] = useState(c.name);
  const [budget, setBudget] = useState(c.monthlyBudget ? String(c.monthlyBudget).replace(".", ",") : "");
  const { busy, error, run } = useSaver();
  const save = (next: { name?: string; isActive?: boolean; defaultNature?: FinanceNature | null; monthlyBudget?: number | null }) =>
    run(() =>
      saveFinanceCategory({
        id: c.id,
        kind: c.kind,
        name: next.name ?? c.name,
        isActive: next.isActive ?? c.isActive,
        defaultNature: next.defaultNature !== undefined ? next.defaultNature : c.defaultNature,
        monthlyBudget: next.monthlyBudget,
      }),
    );

  return (
    <li className={`flex flex-wrap items-center gap-2 rounded-xl border border-border px-3 py-2 transition-colors hover:border-primary/40 ${c.isActive ? "" : "opacity-60"}`}>
      {canWrite ? (
        <Input
          aria-label="Nome da categoria"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name.trim() !== c.name && save({ name })}
          className={c.kind === "expense" ? "h-8 w-full font-semibold" : "h-8 min-w-[10rem] flex-1"}
        />
      ) : (
        <span className={c.kind === "expense" ? "w-full font-semibold text-foreground" : "flex-1 font-semibold text-foreground"}>{c.name}</span>
      )}
      {c.kind === "expense" ? (
        canWrite ? (
          <Select value={c.defaultNature ?? NONE} onValueChange={(v) => save({ defaultNature: v && v !== NONE ? (v as FinanceNature) : null })}>
            <SelectTrigger className="h-8 w-40" aria-label="Tipo sugerido"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Sem tipo sugerido</SelectItem>
              {(Object.keys(NATURE_LABEL) as FinanceNature[]).map((n) => <SelectItem key={n} value={n}>{NATURE_LABEL[n]}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : c.defaultNature ? (
          <span className="text-[11px] font-semibold text-card-beige-muted-foreground">{NATURE_LABEL[c.defaultNature]}</span>
        ) : null
      ) : null}
      {c.kind === "expense" ? (
        canWrite ? (
          <label className="flex items-center gap-1 text-[11px] text-card-beige-muted-foreground">
            Orçamento/mês R$
            <Input
              aria-label={`Orçamento mensal de ${c.name}`}
              inputMode="decimal"
              value={budget}
              placeholder="sem"
              onChange={(e) => setBudget(e.target.value)}
              onBlur={() => {
                const raw = budget.trim();
                const v = raw ? Number(raw.replace(/\./g, "").replace(",", ".")) : null;
                if (raw && !(v !== null && Number.isFinite(v) && v >= 0)) return;
                if ((v ?? null) !== (c.monthlyBudget ?? null)) save({ monthlyBudget: v });
              }}
              className="h-8 w-24"
            />
          </label>
        ) : c.monthlyBudget ? (
          <span className="text-[11px] text-card-beige-muted-foreground">Orçamento {c.monthlyBudget.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}/mês</span>
        ) : null
      ) : null}
      {c.suggested ? <span className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">sugerida</span> : null}
      {canWrite ? (
        <Button variant="ghost" size="sm" onClick={() => save({ isActive: !c.isActive })} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {c.isActive ? "Desativar" : "Reativar"}
        </Button>
      ) : null}
      {error ? <span className="w-full text-[11px] text-destructive">{error}</span> : null}
    </li>
  );
}

function CenterRow({ c, canWrite }: { c: FinanceCostCenter; canWrite: boolean }) {
  const [name, setName] = useState(c.name);
  const { busy, error, run } = useSaver();
  const save = (next: { name?: string; isActive?: boolean }) =>
    run(() => saveFinanceCostCenter({ id: c.id, name: next.name ?? c.name, isActive: next.isActive ?? c.isActive }));
  return (
    <li className={`flex flex-wrap items-center gap-2 rounded-xl border border-border px-3 py-2 transition-colors hover:border-primary/40 ${c.isActive ? "" : "opacity-60"}`}>
      {canWrite ? (
        <Input
          aria-label="Nome da área"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name.trim() !== c.name && save({ name })}
          className="h-8 min-w-[10rem] flex-1"
        />
      ) : (
        <span className="flex-1 font-semibold text-foreground">{c.name}</span>
      )}
      {c.suggested ? <span className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">sugerida</span> : null}
      {canWrite ? (
        <Button variant="ghost" size="sm" onClick={() => save({ isActive: !c.isActive })} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {c.isActive ? "Desativar" : "Reativar"}
        </Button>
      ) : null}
      {error ? <span className="w-full text-[11px] text-destructive">{error}</span> : null}
    </li>
  );
}

function NewItem({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => Promise<{ ok: true } | { ok: false; error: string }> }) {
  const [name, setName] = useState("");
  const { busy, error, run } = useSaver();
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    run(() => onAdd(name), () => setName(""));
  }
  return (
    <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap gap-2">
      <Input aria-label={placeholder} value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} maxLength={80} className="h-9 min-w-0 flex-1" />
      <Button type="submit" size="sm" disabled={busy}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Adicionar</Button>
      {error ? <span className="w-full text-[11px] text-destructive">{error}</span> : null}
    </form>
  );
}

/**
 * Categorias (de onde vem e para onde vai o dinheiro) e centros de custo
 * (qual área da empresa gasta). Desativar não apaga: o histórico fica.
 */
export function CategoriesView({
  categories,
  costCenters,
  canWrite,
}: {
  categories: FinanceCategory[];
  costCenters: FinanceCostCenter[];
  canWrite: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {(["income", "expense"] as FinanceKind[]).map((k, i) => (
          <motion.section
            key={k}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.06 }}
            className="card-premium rounded-2xl p-5 transition-shadow duration-200 hover:shadow-lg"
          >
            <h3 className={`text-h2 font-bold ${k === "income" ? "text-success" : "text-destructive"}`}>
              {k === "income" ? "Categorias de receita" : "Categorias de despesa"}
            </h3>
            <p className="mt-1 text-[12px] text-card-beige-muted-foreground">
              {k === "income"
                ? "De onde vem o dinheiro."
                : "Para onde vai o dinheiro. O tipo sugerido (fixa, variável…) é preenchido sozinho ao escolher a categoria num lançamento. Orçamento/mês: quanto a Primo Invest pretende gastar por mês — o painel compara com o realizado e o sino avisa em 80% e acima de 100%."}
            </p>
            <ul className="mt-3 space-y-2">
              {categories.filter((c) => c.kind === k).map((c) => <CategoryRow key={c.id} c={c} canWrite={canWrite} />)}
            </ul>
            {canWrite ? <NewItem placeholder="Nova categoria" onAdd={(name) => saveFinanceCategory({ kind: k, name, isActive: true })} /> : null}
          </motion.section>
        ))}
      </div>
      <motion.section
        id="centros-de-custo"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.12 }}
        className="card-premium rounded-2xl p-5 transition-shadow duration-200 hover:shadow-lg"
      >
        <h3 className="text-h2 font-bold text-foreground">Centros de custo (áreas da empresa)</h3>
        <p className="mt-1 text-[12px] text-card-beige-muted-foreground">
          Mostram qual área consome cada despesa. Um lançamento pode ser dividido entre várias áreas — a soma sempre bate com o valor total.
        </p>
        <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
          {costCenters.map((c) => <CenterRow key={c.id} c={c} canWrite={canWrite} />)}
        </ul>
        {canWrite ? <NewItem placeholder="Nova área" onAdd={(name) => saveFinanceCostCenter({ name, isActive: true })} /> : null}
      </motion.section>
    </div>
  );
}
