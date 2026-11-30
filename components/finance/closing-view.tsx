"use client";

import { AlertTriangle, CheckCircle2, Info, Loader2, Lock, LockOpen } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slicer } from "@/components/finance/finance-dashboard";
import { closeFinanceMonth, reopenFinanceMonth } from "@/lib/actions/finance";
import type { FinanceClosure } from "@/lib/data/finance";
import { reportActionError } from "@/lib/utils/action-error";
import { formatCurrencyBRL, formatDateTime } from "@/lib/utils/format";
import {
  closingChecklist,
  lastMonths,
  monthLabel,
  monthSnapshot,
  pendingCount,
  type FinanceAccount,
  type FinanceEntry,
  type FinanceMovement,
  type MonthSnapshot,
} from "@/lib/utils/finance";

const SNAP_ROWS: { key: keyof MonthSnapshot; label: string; hint: string }[] = [
  { key: "receitasCaixa", label: "Receitas recebidas", hint: "regime de caixa" },
  { key: "despesasCaixa", label: "Despesas pagas", hint: "regime de caixa" },
  { key: "resultadoCaixa", label: "Resultado de caixa", hint: "recebido − pago" },
  { key: "receitasCompetencia", label: "Receitas do mês", hint: "regime de competência" },
  { key: "despesasCompetencia", label: "Despesas do mês", hint: "regime de competência" },
  { key: "resultadoCompetencia", label: "Resultado do mês", hint: "regime de competência" },
  { key: "custosFixos", label: "Custos fixos pagos", hint: "tipo Fixa" },
  { key: "custosVariaveis", label: "Custos variáveis pagos", hint: "tipo Variável" },
  { key: "saldoFinal", label: "Saldo das contas no fim do mês", hint: "todas as contas" },
  { key: "aPagarEmAberto", label: "Ficou a pagar", hint: "competência do mês, em aberto" },
  { key: "aReceberEmAberto", label: "Ficou a receber", hint: "competência do mês, em aberto" },
];

/**
 * Fechamento do mês (Etapa A1): pendências contábeis com atalho para a
 * lista certa, retrato dos números e os botões Fechar mês / Reabrir.
 * Mês fechado = números travados no banco.
 */
export function ClosingView({
  accounts,
  entries,
  movements,
  closures,
  today,
  canClose,
}: {
  accounts: FinanceAccount[];
  entries: FinanceEntry[];
  movements: FinanceMovement[];
  closures: FinanceClosure[];
  today: string;
  canClose: boolean;
}) {
  const router = useRouter();
  const months = useMemo(() => lastMonths(today, 12).reverse(), [today]);
  // Começa no mês anterior (o que normalmente se fecha).
  const [month, setMonth] = useState(months[1] ?? months[0]);
  const [confirming, setConfirming] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const closure = closures.find((c) => c.month === month) ?? null;
  const closed = closure?.status === "closed";
  const items = useMemo(() => closingChecklist({ accounts, entries, movements, month, today }), [accounts, entries, movements, month, today]);
  const pending = pendingCount(items);
  const live = useMemo(() => monthSnapshot({ accounts, entries, movements, month }), [accounts, entries, movements, month]);
  const shown = closed ? (closure!.snapshot as unknown as MonthSnapshot) : live;

  async function act(fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (!r.ok) return setError(r.error);
      setConfirming(false);
      setReopening(false);
      setReason("");
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  }

  const statusOf = (m: string) => closures.find((c) => c.month === m)?.status;

  return (
    <div className="space-y-5">
      <section className="block-navy-3d rounded-2xl p-4 md:p-5">
        <Slicer
          label="Mês"
          value={month}
          options={months.map((m) => ({ value: m, label: `${monthLabel(m)}${statusOf(m) === "closed" ? " · fechado" : ""}` }))}
          onChange={(v) => {
            setMonth(v);
            setConfirming(false);
            setReopening(false);
            setError(null);
          }}
        />
      </section>

      <motion.section
        key={month}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className={`card-premium flex flex-col gap-3 rounded-2xl border-l-4 p-5 md:flex-row md:items-center md:justify-between ${closed ? "border-l-primary" : "border-l-warning"}`}
      >
        <div className="flex items-start gap-3">
          {closed ? <Lock className="mt-0.5 h-5 w-5 text-primary" /> : <LockOpen className="mt-0.5 h-5 w-5 text-warning" />}
          <div>
            <p className="text-lg font-bold text-foreground">
              {monthLabel(month)} — {closed ? "mês fechado" : closure?.status === "reopened" ? "reaberto" : "aberto"}
            </p>
            <p className="text-[12px] text-card-beige-muted-foreground">
              {closed
                ? `Fechado em ${formatDateTime(closure!.closedAt)}${closure!.closedByName ? ` por ${closure!.closedByName}` : ""}${closure!.pendingCount ? ` com ${closure!.pendingCount} pendência(s)` : " sem pendências"}. Pagamentos com data neste mês e lançamentos desta competência estão travados.`
                : closure?.status === "reopened"
                  ? `Reaberto em ${formatDateTime(closure.reopenedAt!)}${closure.reopenedByName ? ` por ${closure.reopenedByName}` : ""}: ${closure.reopenReason}`
                  : pending
                    ? `${pending} pendência(s) para conferir antes de fechar.`
                    : "Nenhuma pendência: pronto para fechar."}
            </p>
            {error ? <p role="alert" className="mt-1 text-[12px] font-semibold text-destructive">{error}</p> : null}
          </div>
        </div>
        {canClose ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {closed ? (
              reopening ? (
                <>
                  <Input id="reopen-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motivo da reabertura (mín. 10 letras)" className="w-64" />
                  <Button variant="ghost" onClick={() => setReopening(false)} disabled={busy}>Voltar</Button>
                  <Button variant="destructive" onClick={() => act(() => reopenFinanceMonth({ month, reason }))} disabled={busy || reason.trim().length < 10}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockOpen className="h-4 w-4" />} Reabrir
                  </Button>
                </>
              ) : (
                <Button variant="outline" onClick={() => setReopening(true)}><LockOpen className="h-4 w-4" /> Reabrir mês</Button>
              )
            ) : confirming ? (
              <>
                <span className="text-[12px] font-semibold text-foreground">
                  {pending ? `Fechar com ${pending} pendência(s)?` : "Fechar o mês?"} Os números ficam travados.
                </span>
                <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>Voltar</Button>
                <Button onClick={() => act(() => closeFinanceMonth({ month }))} disabled={busy} className="font-bold">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} Sim, fechar
                </Button>
              </>
            ) : (
              <Button onClick={() => setConfirming(true)} disabled={month > today.slice(0, 7)} className="font-bold">
                <Lock className="h-4 w-4" /> Fechar mês
              </Button>
            )}
          </div>
        ) : (
          <p className="max-w-xs text-[11px] text-card-beige-muted-foreground">Fechar e reabrir o mês pede a permissão “Fechar e reabrir mês” (Administração → Perfis e permissões).</p>
        )}
      </motion.section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <section className="card-premium rounded-2xl p-5 xl:col-span-3">
          <h3 className="text-sm font-bold text-foreground">Pendências para conferir</h3>
          <p className="text-[11px] text-card-beige-muted-foreground">Clique numa linha para abrir os lançamentos. As marcadas em amarelo contam como pendência.</p>
          <ul className="mt-3 space-y-2">
            {items.map((it, i) => {
              const ok = it.count === 0;
              return (
                <motion.li key={it.key} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: i * 0.03 }}>
                  <Link
                    href={it.href}
                    className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 transition-all hover:-translate-y-0.5 hover:border-primary/60 ${
                      ok ? "border-border/60 opacity-75" : it.severity === "atencao" ? "border-warning/60 bg-warning/10" : "border-info/40 bg-info/5"
                    }`}
                  >
                    {ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    ) : it.severity === "atencao" ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-foreground">{it.label}</span>
                      <span className="block text-[11px] text-card-beige-muted-foreground">{ok ? "Nada aqui." : it.hint}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-bold tabular-nums text-foreground">{it.count}</span>
                      {it.amount !== null && it.count > 0 ? <span className="block text-[11px] tabular-nums text-card-beige-muted-foreground">{formatCurrencyBRL(it.amount)}</span> : null}
                    </span>
                  </Link>
                </motion.li>
              );
            })}
          </ul>
        </section>

        <section className="card-premium rounded-2xl p-5 xl:col-span-2">
          <h3 className="text-sm font-bold text-foreground">{closed ? "Retrato guardado no fechamento" : "Retrato do mês (agora)"}</h3>
          <p className="text-[11px] text-card-beige-muted-foreground">
            {closed ? "Os números como estavam quando o mês foi fechado." : "É isto que fica guardado ao fechar."}
          </p>
          <dl className="mt-3 divide-y divide-border/60">
            {SNAP_ROWS.map((r) => {
              const v = Number(shown?.[r.key] ?? 0);
              return (
                <div key={r.key} className="flex items-baseline justify-between gap-3 py-1.5">
                  <dt className="min-w-0">
                    <span className="block text-[13px] text-foreground">{r.label}</span>
                    <span className="block text-[10px] text-card-beige-muted-foreground">{r.hint}</span>
                  </dt>
                  <dd className={`shrink-0 text-sm font-semibold tabular-nums ${v < 0 ? "text-destructive" : "text-foreground"}`}>{formatCurrencyBRL(v)}</dd>
                </div>
              );
            })}
          </dl>
        </section>
      </div>

      <section className="card-premium rounded-2xl p-5">
        <h3 className="text-sm font-bold text-foreground">Histórico de fechamentos</h3>
        {closures.length === 0 ? (
          <p className="mt-2 text-xs text-card-beige-muted-foreground">Nenhum mês fechado ainda.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                  <th className="py-2 pr-3">Mês</th>
                  <th className="py-2 pr-3">Situação</th>
                  <th className="py-2 pr-3">Fechado</th>
                  <th className="py-2 pr-3 text-right">Pendências</th>
                  <th className="py-2">Reabertura</th>
                </tr>
              </thead>
              <tbody>
                {closures.map((c) => (
                  <tr key={c.month} className="border-b border-border/60">
                    <td className="py-2 pr-3">
                      <button type="button" onClick={() => setMonth(c.month)} className="font-semibold text-accent hover:underline">{monthLabel(c.month)}</button>
                    </td>
                    <td className="py-2 pr-3">{c.status === "closed" ? "Fechado" : "Reaberto"}</td>
                    <td className="py-2 pr-3 text-xs text-card-beige-muted-foreground">{formatDateTime(c.closedAt)}{c.closedByName ? ` · ${c.closedByName}` : ""}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{c.pendingCount}</td>
                    <td className="py-2 text-xs text-card-beige-muted-foreground">{c.reopenedAt ? `${formatDateTime(c.reopenedAt)} · ${c.reopenReason}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
