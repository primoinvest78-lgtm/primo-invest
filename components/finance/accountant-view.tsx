"use client";

import { Check, Loader2, MessageSquare, Sparkles, Tags } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { aplicarSugestao, gerarParecer, perguntarContadora, sugerirClassificacoes, type Parecer, type Sugestao } from "@/lib/actions/finance-ai";
import { reportActionError } from "@/lib/utils/action-error";
import { formatCurrencyBRL } from "@/lib/utils/format";

const PERIODS = [
  { key: "mes", label: "Este mês" },
  { key: "anterior", label: "Mês anterior" },
  { key: "3m", label: "Últimos 3 meses" },
  { key: "12m", label: "Últimos 12 meses" },
] as const;

function range(key: (typeof PERIODS)[number]["key"], today: string): { de: string; ate: string } {
  const [y, m] = today.split("-").map(Number);
  const iso = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm - 1, dd)).toISOString().slice(0, 10);
  if (key === "mes") return { de: iso(y, m, 1), ate: today };
  if (key === "anterior") return { de: iso(y, m - 1, 1), ate: iso(y, m, 0) };
  if (key === "3m") return { de: iso(y, m - 2, 1), ate: today };
  return { de: iso(y, m - 11, 1), ate: today };
}

function Block({ index, icon: Icon, title, subtitle, children }: { index: number; icon: typeof Sparkles; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.06 }}
      whileHover={{ y: -2 }}
      className="card-premium space-y-3 rounded-2xl p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><Icon className="h-4 w-4" /></span>
        <div className="min-w-0">
          <h3 className="font-bold text-foreground">{title}</h3>
          <p className="text-[12px] text-card-beige-muted-foreground">{subtitle}</p>
        </div>
      </div>
      {children}
    </motion.section>
  );
}

function List({ title, items, tone }: { title: string; items: string[]; tone?: "warn" }) {
  if (!items.length) return null;
  return (
    <div>
      <p className={`text-[11px] font-bold uppercase tracking-[0.1em] ${tone === "warn" ? "text-destructive" : "text-card-beige-muted-foreground"}`}>{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}

export function AccountantView({ today, canWrite }: { today: string; canWrite: boolean }) {
  const router = useRouter();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("mes");
  const [parecer, setParecer] = useState<Parecer | null>(null);
  const [sugestoes, setSugestoes] = useState<Sugestao[] | null>(null);
  const [aplicadas, setAplicadas] = useState<Set<string>>(new Set());
  const [pergunta, setPergunta] = useState("");
  const [resposta, setResposta] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "parecer" | "sugestoes" | "pergunta" | string>(null);
  const [error, setError] = useState<{ where: string; text: string } | null>(null);

  async function run<T>(where: string, fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, done: (d: T) => void) {
    setBusy(where);
    setError(null);
    try {
      const r = await fn();
      if (r.ok) done(r.data);
      else setError({ where, text: r.error });
    } catch (err) {
      reportActionError(err, "A IA não respondeu agora.");
    } finally {
      setBusy(null);
    }
  }

  async function aplicar(s: Sugestao) {
    setBusy(s.entryId);
    setError(null);
    try {
      const r = await aplicarSugestao({ entryId: s.entryId, tipo: s.tipo, areaId: s.areaId });
      if (!r.ok) return setError({ where: "sugestoes", text: r.error });
      setAplicadas((prev) => new Set(prev).add(s.entryId));
      router.refresh();
    } catch (err) {
      reportActionError(err, "Não foi possível aplicar.");
    } finally {
      setBusy(null);
    }
  }

  const err = (where: string) => (error?.where === where ? <p className="text-[12px] font-semibold text-destructive">{error.text}</p> : null);

  return (
    <div className="space-y-4">
      <p className="rounded-2xl border border-primary/40 bg-primary/10 p-3 text-[12px] text-foreground">
        A IA contadora lê o <b>Retrato financeiro</b> e só <b>sugere e explica</b>: nada é gravado sem alguém clicar em <b>Aplicar</b>. Ela não dá recomendação de investimento nem parecer fiscal — assuntos de imposto e lei continuam com o contador responsável. Cada análise usa a IA e tem um custo pequeno.
      </p>

      <Block index={0} icon={Sparkles} title="Parecer do período" subtitle="Resumo, destaques, alertas e o que fazer, escritos a partir dos números do sistema.">
        <div className="flex flex-wrap items-center gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={`rounded-full px-3 py-1 text-[12px] font-semibold transition ${period === p.key ? "bg-primary text-primary-foreground" : "bg-black/5 text-foreground hover:bg-black/10"}`}
            >
              {p.label}
            </button>
          ))}
          <Button onClick={() => run("parecer", () => gerarParecer(range(period, today)), setParecer)} disabled={busy !== null} className="ml-auto font-bold">
            {busy === "parecer" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Gerar parecer
          </Button>
        </div>
        {busy === "parecer" ? <p className="text-[12px] text-card-beige-muted-foreground">Lendo os números… leva uns 20 segundos.</p> : null}
        {err("parecer")}
        {parecer ? (
          <div className="space-y-3 rounded-xl bg-black/[0.03] p-4">
            <p className="text-sm leading-relaxed">{parecer.resumo}</p>
            <List title="Destaques" items={parecer.destaques} />
            <List title="Alertas" items={parecer.alertas} tone="warn" />
            <List title="O que fazer" items={parecer.recomendacoes} />
          </div>
        ) : null}
      </Block>

      <Block index={1} icon={Tags} title="Sugestões de classificação" subtitle="Despesas sem tipo (fixa, variável…) ou sem área: a IA sugere e você confirma uma a uma.">
        <Button variant="outline" onClick={() => run("sugestoes", () => sugerirClassificacoes(), (d) => { setSugestoes(d); setAplicadas(new Set()); })} disabled={busy !== null}>
          {busy === "sugestoes" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Tags className="h-4 w-4" />} Buscar sugestões
        </Button>
        {err("sugestoes")}
        {sugestoes && sugestoes.length === 0 ? <p className="text-sm text-card-beige-muted-foreground">Nenhuma despesa sem tipo ou sem área. Está tudo classificado.</p> : null}
        {sugestoes && sugestoes.length > 0 ? (
          <ul className="space-y-2">
            {sugestoes.map((s) => {
              const done = aplicadas.has(s.entryId);
              return (
                <li key={s.entryId} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-black/10 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{s.descricao}</p>
                    <p className="text-[12px] text-card-beige-muted-foreground">
                      {formatCurrencyBRL(s.valor)} · vence {s.vencimento.split("-").reverse().join("/")}
                    </p>
                    <p className="mt-1 text-[12px]">
                      {s.tipoLabel ? <span className="mr-2 rounded-full bg-primary/15 px-2 py-0.5 font-bold">Tipo: {s.tipoLabel}</span> : null}
                      {s.areaNome ? <span className="rounded-full bg-info/15 px-2 py-0.5 font-bold">Área: {s.areaNome}</span> : null}
                    </p>
                    <p className="mt-1 text-[12px] text-card-beige-muted-foreground">{s.motivo}</p>
                  </div>
                  {canWrite ? (
                    done ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-bold text-success"><Check className="h-4 w-4" /> Aplicado</span>
                    ) : (
                      <Button size="sm" onClick={() => aplicar(s)} disabled={busy !== null}>
                        {busy === s.entryId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Aplicar
                      </Button>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </Block>

      <Block index={2} icon={MessageSquare} title="Pergunte à contadora" subtitle="Perguntas sobre o caixa da Primo Invest nos últimos 12 meses. Ex.: “Por que o resultado de novembro caiu?”">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void run("pergunta", () => perguntarContadora({ pergunta }), setResposta);
          }}
        >
          <Input value={pergunta} onChange={(e) => setPergunta(e.target.value)} maxLength={600} placeholder="Escreva sua pergunta" className="flex-1" />
          <Button type="submit" disabled={busy !== null || pergunta.trim().length < 5}>
            {busy === "pergunta" ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />} Perguntar
          </Button>
        </form>
        {err("pergunta")}
        {resposta ? <p className="whitespace-pre-line rounded-xl bg-black/[0.03] p-4 text-sm leading-relaxed">{resposta}</p> : null}
      </Block>
    </div>
  );
}
