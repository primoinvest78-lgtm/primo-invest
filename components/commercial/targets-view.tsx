"use client";

import { Loader2, Save } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Slicer } from "@/components/finance/finance-dashboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveSalesTarget } from "@/lib/actions/sales-targets";
import type { TeamMember } from "@/lib/data/credit-letters";
import type { SalesTarget } from "@/lib/data/commercial-performance";
import { addMonths, monthLabel } from "@/lib/utils/finance";
import { formatCurrencyBRL } from "@/lib/utils/format";

function num(v: string): number {
  const s = v.trim();
  if (!s) return 0;
  return s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
}

function TargetRow({ member, month, target, canEdit, index }: { member: TeamMember; month: string; target: SalesTarget | undefined; canEdit: boolean; index: number }) {
  const router = useRouter();
  const [credit, setCredit] = useState(target ? String(target.creditTarget).replace(".", ",") : "");
  const [ops, setOps] = useState(target ? String(target.operationsTarget) : "");
  const [notes, setNotes] = useState(target?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save() {
    setBusy(true);
    setMsg(null);
    const r = await saveSalesTarget({ memberId: member.id, month, creditTarget: num(credit), operationsTarget: Number(ops || 0), notes });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: "Meta salva" });
    router.refresh();
  }

  return (
    <motion.tr initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: index * 0.03 }} className="border-b border-border/60 align-top transition-colors hover:bg-primary/5">
      <td className="py-2 pr-3 font-semibold text-foreground">{member.fullName || "Sem nome"}</td>
      {canEdit ? (
        <>
          <td className="py-2 pr-3"><Input aria-label={`Meta de crédito de ${member.fullName}`} inputMode="decimal" value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="0,00" className="h-8 w-36" /></td>
          <td className="py-2 pr-3"><Input aria-label={`Meta de operações de ${member.fullName}`} inputMode="numeric" value={ops} onChange={(e) => setOps(e.target.value.replace(/\D/g, ""))} placeholder="0" className="h-8 w-20" /></td>
          <td className="py-2 pr-3"><Input aria-label={`Observação da meta de ${member.fullName}`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className="h-8 min-w-[160px]" /></td>
          <td className="py-2 text-right">
            <Button size="sm" onClick={save} disabled={busy}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salvar</Button>
            {msg ? <span className={`block pt-1 text-[11px] font-semibold ${msg.ok ? "text-success" : "text-destructive"}`} role="status">{msg.text}</span> : null}
          </td>
        </>
      ) : (
        <>
          <td className="py-2 pr-3 tabular-nums">{target ? formatCurrencyBRL(target.creditTarget) : "—"}</td>
          <td className="py-2 pr-3 tabular-nums">{target ? target.operationsTarget : "—"}</td>
          <td className="py-2 pr-3 text-xs text-card-beige-muted-foreground">{target?.notes ?? ""}</td>
          <td />
        </>
      )}
    </motion.tr>
  );
}

/** Metas mensais da equipe (Etapa 5b): uma linha por pessoa, no mês escolhido. */
export function TargetsView({ team, targets, today, canEdit }: { team: TeamMember[]; targets: SalesTarget[]; today: string; canEdit: boolean }) {
  const current = today.slice(0, 7);
  const options = [-1, 0, 1, 2].map((n) => addMonths(`${current}-01`, n).slice(0, 7));
  const [month, setMonth] = useState(current);
  const ofMonth = targets.filter((t) => t.month === month);
  const totalCredit = ofMonth.reduce((s, t) => s + t.creditTarget, 0);
  const totalOps = ofMonth.reduce((s, t) => s + t.operationsTarget, 0);

  return (
    <div className="space-y-5">
      <section className="block-navy-3d grid grid-cols-1 gap-4 rounded-2xl p-4 md:grid-cols-[1fr_auto] md:items-end md:p-5">
        <Slicer label="Mês da meta" value={month} options={options.map((m) => ({ value: m, label: monthLabel(m) }))} onChange={setMonth} />
        <p className="text-sm text-secondary-foreground/85">
          Meta da equipe em {monthLabel(month)}: <b className="text-secondary-foreground">{formatCurrencyBRL(totalCredit)}</b> · <b className="text-secondary-foreground">{totalOps}</b> operação(ões)
        </p>
      </section>

      {!canEdit ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-body-sm text-card-beige-muted-foreground">
          Você vê as metas; quem cria e altera é quem tem a permissão <b>“Definir metas comerciais”</b> (Administrador e Gestor, pela matriz de permissões).
        </p>
      ) : null}

      <section className="card-premium min-w-0 rounded-2xl p-4 md:p-5">
        <h2 className="mb-1 text-sm font-bold text-foreground">Metas de {monthLabel(month)}</h2>
        <p className="mb-3 text-[11px] text-card-beige-muted-foreground">Crédito a vender (R$) e número de operações de carta no mês. Salvar de novo atualiza a meta (fica na auditoria).</p>
        {team.length === 0 ? (
          <p className="py-6 text-center text-body-sm text-card-beige-muted-foreground">Nenhuma pessoa ativa na equipe.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-[0.1em] text-card-beige-muted-foreground">
                  <th className="py-2 pr-3">Pessoa</th>
                  <th className="py-2 pr-3">Crédito (R$)</th>
                  <th className="py-2 pr-3">Operações</th>
                  <th className="py-2 pr-3">Observação</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {team.map((m, i) => (
                  <TargetRow key={`${m.id}-${month}`} member={m} month={month} target={ofMonth.find((t) => t.memberId === m.id)} canEdit={canEdit} index={i} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
