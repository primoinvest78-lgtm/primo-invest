"use client";

import { FlaskConical, Loader2, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { loadFinanceSamples, removeFinanceSamples } from "@/lib/actions/finance";
import { reportActionError } from "@/lib/utils/action-error";

/**
 * Dados de exemplo da Gestão Financeira: carregam um cenário completo
 * (contas, receitas, despesas, pagamento parcial, conta paga com multa,
 * transferência, divisão entre áreas, vencidas, vencendo hoje e futuras) para
 * ver o módulo funcionando. "Remover exemplos" apaga só o que é exemplo.
 */
export function SamplesPanel({ hasSamples, sampleCount }: { hasSamples: boolean; sampleCount: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"load" | "remove" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function act(kind: "load" | "remove") {
    setBusy(kind);
    setError(null);
    setDone(null);
    try {
      const r = kind === "load" ? await loadFinanceSamples() : await removeFinanceSamples();
      if (!r.ok) return setError(r.error);
      setDone(kind === "load" ? "Exemplos carregados. Navegue pelas abas para ver tudo funcionando." : "Exemplos removidos. Os dados reais não foram tocados.");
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
