"use client";

import { Loader2, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { generateOperationIncome, saveFinanceSettings } from "@/lib/actions/finance";
import type { FinanceSettings } from "@/lib/data/finance";
import { reportActionError } from "@/lib/utils/action-error";
import type { FinanceCategory } from "@/lib/utils/finance";

/**
 * Receita das operações de carta (item 14): o percentual que a Primo Invest
 * recebe sobre o crédito de cada operação vira uma receita "a receber", com a
 * origem identificada (grupo, cota, cliente, administradora) e sem duplicar.
 * Só o valor que é da Primo Invest — nunca o crédito do cliente.
 */
export function OperationIncomePanel({
  settings,
  categories,
  pending,
  canWrite,
}: {
  settings: FinanceSettings | null;
  categories: FinanceCategory[];
  pending: number;
  canWrite: boolean;
}) {
  const router = useRouter();
  const incomeCats = categories.filter((c) => c.kind === "income" && c.isActive);
  const defaultCat = settings?.operationIncomeCategoryId ?? incomeCats.find((c) => c.name.toLowerCase() === "comissões")?.id ?? incomeCats[0]?.id ?? "";
  const [pct, setPct] = useState(settings ? String(settings.operationCommissionPct).replace(".", ",") : "");
  const [days, setDays] = useState(String(settings?.operationCommissionDays ?? 30));
  const [catId, setCatId] = useState(defaultCat);
  const [busy, setBusy] = useState<null | "save" | "gen">(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (settings === null) {
    return (
      <p className="card-premium rounded-2xl p-4 text-[12px] text-card-beige-muted-foreground">
        Receita das operações de carta: falta rodar o comando do banco que ativa esta função.
      </p>
    );
  }

  async function save() {
    setBusy("save");
    setMsg(null);
    try {
      const v = Number(pct.replace(",", "."));
      const r = await saveFinanceSettings({ operationCommissionPct: Number.isFinite(v) ? v : -1, operationCommissionDays: Number(days), operationIncomeCategoryId: catId || null });
      setMsg(r.ok ? { ok: true, text: "Configuração salva." } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível salvar.");
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    setBusy("gen");
    setMsg(null);
    try {
      const r = await generateOperationIncome();
      setMsg(r.ok ? { ok: true, text: r.created ? `${r.created} receita(s) criada(s) em Contas a receber.` : "Nenhuma operação nova para gerar receita." } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível gerar as receitas.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="card-premium space-y-3 rounded-2xl border border-primary/40 p-4">
      <div className="flex items-start gap-3">
        <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="font-bold text-foreground">Receita das operações de carta</p>
          <p className="text-[12px] text-card-beige-muted-foreground">
            O percentual que a Primo Invest recebe sobre o crédito de cada operação vira uma receita a receber, com grupo, cota, cliente e administradora. Gerar de novo não duplica.
            {settings.operationCommissionPct > 0 ? ` Hoje: ${String(settings.operationCommissionPct).replace(".", ",")}% do crédito, a receber em ${settings.operationCommissionDays} dias após o início da operação.` : " Defina o percentual para começar."}
          </p>
        </div>
      </div>
      {canWrite ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">
            % sobre o crédito
            <Input id="op-pct" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="Ex.: 1,5" className="mt-1 w-28" />
          </label>
          <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">
            Recebe em (dias)
            <Input id="op-days" type="number" min={0} max={365} value={days} onChange={(e) => setDays(e.target.value)} className="mt-1 w-24" />
          </label>
          <div className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">
            Categoria
            <Select value={catId} onValueChange={(v) => setCatId(String(v ?? ""))}>
              <SelectTrigger className="mt-1 w-48"><SelectValue /></SelectTrigger>
              <SelectContent>{incomeCats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button variant="outline" onClick={save} disabled={busy !== null}>
            {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Salvar configuração
          </Button>
          <Button onClick={generate} disabled={busy !== null || settings.operationCommissionPct <= 0} className="font-bold">
            {busy === "gen" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Gerar receitas das operações{pending ? ` (${pending})` : ""}
          </Button>
        </div>
      ) : null}
      <p className="text-[11px] text-card-beige-muted-foreground">
        {pending ? `${pending} operação(ões) de carta ainda sem receita gerada.` : "Todas as operações de carta já têm a receita gerada."} Operação proposta ou cancelada não entra; operação de mês fechado espera o mês ser reaberto.
      </p>
      {msg ? <p className={`text-[12px] font-semibold ${msg.ok ? "text-success" : "text-destructive"}`}>{msg.text}</p> : null}
    </motion.section>
  );
}
