"use client";

import { AlertTriangle, ArrowLeftRight, CalendarClock, ChevronRight, FileWarning, Files, Gavel, Hourglass, Info } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";

import type { AttentionItem } from "@/lib/data/credit-letters";

const ICON: Record<AttentionItem["kind"], typeof Info> = {
  overdue: AlertTriangle,
  assembly: CalendarClock,
  homologation: Gavel,
  stalled_analysis: Hourglass,
  stale_financial: FileWarning,
  primo_role: Info,
  transfer: ArrowLeftRight,
  documents: Files,
};

const STRIPE: Record<AttentionItem["severity"], string> = {
  critical: "border-l-destructive",
  warning: "border-l-warning",
  info: "border-l-info",
};

export function AttentionList({ items }: { items: AttentionItem[] }) {
  return (
    <div className="card-premium rounded-2xl p-5 md:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-h2 font-bold text-foreground">Atenção necessária</h3>
        <span className="text-xs text-card-beige-muted-foreground">
          {items.length === 0 ? "Nada pendente" : `${items.length} ${items.length === 1 ? "ponto" : "pontos"}`}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-body-sm text-card-beige-muted-foreground">
          Nenhuma parcela em atraso, assembleia próxima, contemplação aguardando conclusão da conferência, análise parada, transferência sem confirmação, documento pendente ou valor desatualizado.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.slice(0, 12).map((item, i) => {
            const Icon = ICON[item.kind];
            return (
              <motion.li
                key={`${item.kind}-${item.href}-${i}`}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, delay: i * 0.03 }}
              >
                <Link
                  href={item.href}
                  className={`group flex items-center justify-between gap-3 rounded-xl border border-black/10 border-l-4 bg-black/5 px-3.5 py-2.5 transition-colors hover:bg-black/10 ${STRIPE[item.severity]}`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0 text-card-beige-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block line-clamp-2 break-words text-sm font-semibold text-foreground">{item.title}</span>
                      <span className="block line-clamp-2 break-words text-xs text-card-beige-muted-foreground">{item.detail}</span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-card-beige-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </motion.li>
            );
          })}
          {items.length > 12 ? (
            <li className="pt-1 text-xs text-card-beige-muted-foreground">E mais {items.length - 12} na Carteira de Cartas.</li>
          ) : null}
        </ul>
      )}
    </div>
  );
}
