"use client";

import { motion } from "motion/react";

import { AnimatedNumber } from "@/components/ui/animated-number";
import type { CreditLetter } from "@/lib/data/credit-letters";
import type { CreditLetterFilters } from "@/lib/utils/credit-letter-filters";
import { formatCurrencyBRL } from "@/lib/utils/format";

function Kpi({
  label,
  value,
  hint,
  valueClassName,
  index,
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  valueClassName?: string;
  index: number;
  onClick?: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.04, ease: "easeOut" }}
      whileHover={onClick ? { y: -2 } : undefined}
      className={[
        "card-premium rounded-2xl p-4 text-left transition-all duration-200",
        onClick ? "cursor-pointer hover:border-primary/60 hover:shadow-card" : "",
      ].join(" ")}
    >
      <p className="break-words text-label font-bold uppercase text-card-beige-muted-foreground">{label}</p>
      <p className={["mt-2 break-words text-lg font-bold", valueClassName ?? "text-foreground"].join(" ")}>
        <AnimatedNumber value={value} />
      </p>
      {hint ? <p className="mt-1 break-words text-[11px] text-card-beige-muted-foreground">{hint}</p> : null}
    </motion.button>
  );
}

/**
 * Indicadores da Carteira. Valor atualizado e saldo devedor vêm SÓ de extratos
 * registrados (com data e fonte) — nunca de conta estimada; a cobertura aparece
 * embaixo de cada número.
 */
export function PortfolioKpis({
  letters,
  onFilter,
}: {
  letters: CreditLetter[];
  onFilter?: (patch: Partial<CreditLetterFilters>) => void;
}) {
  const current = letters.filter((l) => l.isCurrent);
  const contemplated = current.filter((l) => l.isContemplated).length;
  const contracted = current.reduce((s, l) => s + Number(l.creditAmount ?? 0), 0);
  const withUpdated = current.filter((l) => l.latestStatement && l.latestStatement.updatedCredit !== null);
  const withBalance = current.filter((l) => l.latestStatement && l.latestStatement.outstandingBalance !== null);
  const updated = withUpdated.reduce((s, l) => s + Number(l.latestStatement?.updatedCredit ?? 0), 0);
  const balance = withBalance.reduce((s, l) => s + Number(l.latestStatement?.outstandingBalance ?? 0), 0);
  const stale = current.filter((l) => l.financialDataStale).length;
  const transfers = current.filter((l) => l.transferPending).length;
  const docs = current.filter((l) => l.documentationIncomplete).length;
  const coverage = (n: number) => `${n} de ${current.length} com extrato`;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
      <Kpi label="Cartas vigentes" value={String(current.length)} index={0} onClick={onFilter ? () => onFilter({}) : undefined} />
      <Kpi
        label="Contempladas"
        value={String(contemplated)}
        hint={`${current.length - contemplated} não contempladas`}
        index={1}
        onClick={onFilter ? () => onFilter({ contemplation: "yes" }) : undefined}
      />
      <Kpi label="Crédito contratado" value={formatCurrencyBRL(contracted)} index={2} />
      <Kpi label="Valor atualizado" value={formatCurrencyBRL(updated)} hint={coverage(withUpdated.length)} index={3} />
      <Kpi label="Saldo devedor" value={formatCurrencyBRL(balance)} hint={coverage(withBalance.length)} index={4} />
      <Kpi
        label="Valores desatualizados"
        value={String(stale)}
        hint="sem extrato ou com mais de 60 dias"
        valueClassName={stale > 0 ? "text-destructive" : "text-foreground"}
        index={5}
        onClick={onFilter ? () => onFilter({ financial: "stale" }) : undefined}
      />
      <Kpi
        label="Transferências pendentes"
        value={String(transfers)}
        valueClassName={transfers > 0 ? "text-destructive" : "text-foreground"}
        index={6}
        onClick={onFilter ? () => onFilter({ operational: "transfer_pending" }) : undefined}
      />
      <Kpi
        label="Documentação incompleta"
        value={String(docs)}
        valueClassName={docs > 0 ? "text-destructive" : "text-foreground"}
        index={7}
        onClick={onFilter ? () => onFilter({ operational: "documentation_incomplete" }) : undefined}
      />
    </div>
  );
}
