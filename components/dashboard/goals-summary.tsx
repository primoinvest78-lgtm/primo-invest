"use client";

import { motion } from "motion/react";
import Link from "next/link";

import type { GoalItem } from "@/lib/mock/dashboard";
import { CHART_SEQUENCE } from "@/lib/design/chart-colors";

export function GoalsSummary({ items }: { items: (GoalItem & { id?: string })[] }) {
  return (
    <section className="card-premium overflow-hidden rounded-2xl p-5 md:p-6">
      <div className="mb-5">
        <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Patrimônio</p>
        <h3 className="mt-1 text-h2 font-bold text-foreground">Metas patrimoniais</h3>
      </div>

      {items.length === 0 ? (
        <p className="text-body-sm text-card-beige-muted-foreground">Nenhuma meta ativa cadastrada.</p>
      ) : (
      <div className="space-y-4">
        {items.map((item, index) => {
          const progress = Math.min(Math.max(item.progress, 0), 100);
          const progressColor = CHART_SEQUENCE[index % CHART_SEQUENCE.length];
          const cardClassName =
            "block rounded-xl border border-border bg-muted/60 p-3.5 transition-colors duration-150 hover:border-primary/40 hover:bg-muted";

          const content = (
            <>
              <div className="flex min-w-0 items-center justify-between gap-4">
                <span className="min-w-0 line-clamp-2 break-words text-sm font-semibold text-foreground">
                  {item.label}
                </span>

                <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                  {item.value} / {item.target}
                </span>
              </div>

              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-background/60">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.55, delay: index * 0.05, ease: "easeOut" }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: progressColor }}
                />
              </div>

              <div className="mt-2 flex justify-end">
                <span className="text-label font-bold uppercase text-muted-foreground">
                  {progress}% concluído
                </span>
              </div>
            </>
          );

          return item.id ? (
            <Link key={item.label} href={`/patrimonio/metas/${item.id}`} className={cardClassName}>
              {content}
            </Link>
          ) : (
            <div key={item.label} className={cardClassName}>
              {content}
            </div>
          );
        })}
      </div>
      )}
    </section>
  );
}
