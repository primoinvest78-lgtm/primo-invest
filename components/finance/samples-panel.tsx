"use client";

import { FlaskConical, Loader2, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { loadCostSamples, loadFinanceSamples, removeFinanceSamples } from "@/lib/actions/finance";
import { reportActionError } from "@/lib/utils/action-error";

/**
 * Dados de exemplo da Gestão Financeira: carregam um cenário completo
 * (contas, receitas, despesas, pagamento parcial, conta paga com multa,
 * transferência, divisão entre áreas, vencidas, vencendo hoje e futuras) para
 * ver o módulo funcionando. "Remover exemplos" apaga só o que é exemplo.
 */
export function SamplesPanel({ hasSamples, sampleCount, hasCostSamples = false }: { hasSamples: boolean; sampleCount: number; hasCostSamples?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"load" | "remove" | "costs" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function act(kind: "load" | "remove" | "costs") {
    setBusy(kind);
    setError(null);
    setDone(null);
    try {
      let r = kind === "load" ? await loadFinanceSamples() : kind === "costs" ? await loadCostSamples() : await removeFinanceSamples();
      // Ao carregar os exemplos, já entram também os de custos fixos e variáveis.
      if (r.ok && kind === "load") r = await loadCostSamples();
      if (!r.ok) return setError(r.error);
      setDone(
        kind === "remove"
          ? "Exemplos removidos. Os dados reais não foram tocados."
          : kind === "costs"
            ? "Exemplos de custos fixos, variáveis, extraordinários e compra de bens criados (3 meses, até este mês)."
            : "Exemplos carregados, com custos fixos e variáveis. Navegue pelas abas para ver tudo funcionando.",
      );
      setConfirming(false);
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível concluir.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="card-premium flex flex-col gap-3 rounded-2xl border border-dashed border-primary/50 p-4 md:flex-row md:items-center md:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="font-bold text-foreground">Dados de exemplo</p>
          <p className="text-[12px] text-card-beige-muted-foreground">
            {hasSamples
              ? `${sampleCount} lançamentos de exemplo carregados (marcados com a etiqueta “Exemplo”). Remova quando terminar de conferir.`
              : "Carregue um cenário de três meses — contas, receitas, despesas, pagamento parcial, conta paga com multa, transferência, divisão entre áreas, contas vencidas, vencendo hoje e futuras — para ver tudo funcionando. Tudo fica marcado como exemplo e sai com um clique."}
          </p>
          {error ? <p role="alert" className="mt-1 text-[12px] font-semibold text-destructive">{error}</p> : null}
          {done ? <p role="status" className="mt-1 text-[12px] font-semibold text-success">{done}</p> : null}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {!hasSamples ? (
          <Button onClick={() => act("load")} disabled={busy !== null} className="font-bold">
            {busy === "load" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />} Carregar exemplos
          </Button>
        ) : !hasCostSamples && !confirming ? (
          <>
            <Button onClick={() => act("costs")} disabled={busy !== null} className="font-bold">
              {busy === "costs" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />} Criar exemplos de custos fixos e variáveis
            </Button>
            <Button variant="outline" onClick={() => setConfirming(true)} disabled={busy !== null}>
              <Trash2 className="h-4 w-4" /> Remover exemplos
            </Button>
          </>
        ) : confirming ? (
          <>
            <span className="self-center text-[12px] font-semibold text-foreground">Apagar todos os exemplos?</span>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy !== null}>Voltar</Button>
            <Button variant="destructive" onClick={() => act("remove")} disabled={busy !== null}>
              {busy === "remove" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Sim, remover
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => setConfirming(true)} disabled={busy !== null}>
            <Trash2 className="h-4 w-4" /> Remover exemplos
          </Button>
        )}
      </div>
    </motion.section>
  );
}
