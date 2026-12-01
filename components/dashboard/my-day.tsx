"use client";

import { AlertTriangle, ChevronRight, ClipboardList, FileText, HandCoins, ShieldAlert, Sparkles, TrendingUp, UserPlus, Users, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";

import type { MyDayData } from "@/lib/data/my-day";
import { MY_DAY_LABEL, MY_DAY_RULES, type MyDayKind } from "@/lib/utils/my-day";

const ICON: Record<MyDayKind, LucideIcon> = {
  task: ClipboardList,
  installment: HandCoins,
  proposal: FileText,
  opportunity: TrendingUp,
  lead: UserPlus,
  client: Users,
  risk: ShieldAlert,
};

/**
 * "Meu dia" (Etapa 7a): as prioridades de quem está usando o sistema,
 * por regras claras (sem IA), do mais urgente ao menos. Cada linha diz o
 * motivo e leva à tela de origem.
 */
export function MyDay({ data, firstName }: { data: MyDayData; firstName: string | null }) {
  const [showRules, setShowRules] = useState(false);
  const kinds = (Object.keys(data.byKind) as MyDayKind[]).filter((k) => data.byKind[k] > 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="block-navy-3d min-w-0 rounded-2xl p-5 md:p-6"
      aria-labelledby="meu-dia-titulo"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-label font-bold uppercase text-primary">
            <Sparkles className="h-3.5 w-3.5" /> Meu dia
          </p>
          <h2 id="meu-dia-titulo" className="mt-1 font-heading text-h2 font-bold text-secondary-foreground">
            {data.total === 0
              ? `Tudo em dia${firstName ? `, ${firstName}` : ""}`
              : `${data.total} ${data.total === 1 ? "prioridade" : "prioridades"} para hoje${firstName ? `, ${firstName}` : ""}`}
          </h2>
        </div>
        {kinds.length ? (
          <div className="flex flex-wrap gap-1.5">
            {kinds.map((k) => (
              <span key={k} className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground">
                {MY_DAY_LABEL[k]} · {data.byKind[k]}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {data.total === 0 ? (
        <p className="mt-3 text-body-sm text-secondary-foreground/80">
          Nenhuma tarefa vencida, parcela em atraso, proposta esperando retorno, oportunidade parada, lead novo sem contato ou cliente esquecido no seu nome.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-2 lg:grid-cols-2">
          {data.items.map((item, i) => {
            const Icon = ICON[item.kind];
            return (
              <motion.li key={item.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.3) }}>
                <Link
                  href={item.href}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/10 px-3.5 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:bg-primary/20"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.score >= 70 ? "bg-destructive text-white" : "bg-primary text-primary-foreground"}`}>
                      {item.score >= 70 ? <AlertTriangle className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block line-clamp-2 break-words text-sm font-semibold text-secondary-foreground">{item.title}</span>
                      <span className="block line-clamp-2 break-words text-xs text-secondary-foreground/75">
                        {MY_DAY_LABEL[item.kind]} · {item.reason}
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
                </Link>
              </motion.li>
            );
          })}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-secondary-foreground/70">
        {data.total > data.items.length ? <span>Mostrando as {data.items.length} mais urgentes de {data.total}.</span> : null}
        <button type="button" onClick={() => setShowRules((v) => !v)} className="font-semibold text-primary hover:underline">
          {showRules ? "Esconder as regras" : "Como a lista é montada?"}
        </button>
      </div>
      {showRules ? (
        <p className="mt-2 max-w-4xl text-[11px] text-secondary-foreground/80">
          Entra o que é seu: tarefas vencidas ou de hoje; parcelas vencidas das operações de que você é responsável (sem responsável, para Administrador e
          Gestor); propostas enviadas há {MY_DAY_RULES.proposalWaitingDays} dias ou mais sem resposta; oportunidades com a previsão de fechamento vencida ou
          paradas há {MY_DAY_RULES.opportunityStaleDays} dias; leads novos há {MY_DAY_RULES.newLeadDays} dias sem contato; seus clientes sem contato há{" "}
          {MY_DAY_RULES.clientNoContactDays} dias; e perfis de risco vencidos. Atraso e valor colocam o item mais acima. Nenhuma inteligência artificial é usada.
        </p>
      ) : null}
    </motion.section>
  );
}
