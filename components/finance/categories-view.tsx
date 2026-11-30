"use client";

import { Loader2, Plus } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveFinanceCategory } from "@/lib/actions/finance";
import { type FinanceCategory, type FinanceKind } from "@/lib/utils/finance";

function CategoryRow({ c, canWrite }: { c: FinanceCategory; canWrite: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(c.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: { name?: string; isActive?: boolean }) {
    setBusy(true);
    setError(null);
    const r = await saveFinanceCategory({ id: c.id, kind: c.kind, name: next.name ?? c.name, isActive: next.isActive ?? c.isActive });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <li className={`flex flex-wrap items-center gap-2 rounded-xl border border-black/10 px-3 py-2 transition-colors hover:border-primary/40 ${c.isActive ? "" : "opacity-60"}`}>
      {canWrite ? (
        <Input
          aria-label="Nome da categoria"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name.trim() !== c.name && save({ name })}
          className="h-8 min-w-0 flex-1"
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

function NewCategory({ kind }: { kind: FinanceKind }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    const r = await saveFinanceCategory({ kind, name, isActive: true });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setName("");
    router.refresh();
  }
  return (
    <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap gap-2">
      <Input aria-label="Nova categoria" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nova categoria" maxLength={80} className="h-9 min-w-0 flex-1" />
      <Button type="submit" size="sm" disabled={busy}><Plus className="h-3.5 w-3.5" /> Adicionar</Button>
      {error ? <span className="w-full text-[11px] text-destructive">{error}</span> : null}
    </form>
  );
}

/** Categorias de receita e despesa (Etapa 4a). Desativar não apaga: o histórico fica. */
export function CategoriesView({ categories, canWrite }: { categories: FinanceCategory[]; canWrite: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {(["income", "expense"] as FinanceKind[]).map((k, i) => (
        <motion.section
          key={k}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: i * 0.06 }}
          className="card-premium rounded-2xl p-5"
        >
          <h3 className={`text-h2 font-bold ${k === "income" ? "text-success" : "text-destructive"}`}>{k === "income" ? "Receitas" : "Despesas"}</h3>
          <ul className="mt-3 space-y-2">
            {categories.filter((c) => c.kind === k).map((c) => <CategoryRow key={c.id} c={c} canWrite={canWrite} />)}
          </ul>
          {canWrite ? <NewCategory kind={k} /> : null}
        </motion.section>
      ))}
    </div>
  );
}
