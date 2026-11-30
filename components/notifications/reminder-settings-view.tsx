"use client";

import { Loader2, Save } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveReminderSetting } from "@/lib/actions/reminders";
import { REMINDER_LABEL, type ReminderSetting } from "@/lib/utils/reminders";

function Row({ s, canEdit, index }: { s: ReminderSetting; canEdit: boolean; index: number }) {
  const router = useRouter();
  const info = REMINDER_LABEL[s.kind];
  const [enabled, setEnabled] = useState(s.enabled);
  const [days, setDays] = useState(String(s.daysBefore));
  const [task, setTask] = useState(s.createTask);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = enabled !== s.enabled || Number(days) !== s.daysBefore || task !== s.createTask;

  async function save() {
    setBusy(true);
    setMsg(null);
    const r = await saveReminderSetting({ kind: s.kind, enabled, daysBefore: Number(days || 0), createTask: task });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: "Salvo" });
    router.refresh();
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.04 }}
      className={`card-premium rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 ${enabled ? "" : "opacity-70"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-heading font-bold text-foreground">{info.name}</h3>
          <p className="text-xs text-card-beige-muted-foreground">{info.help}</p>
        </div>
        <label className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${enabled ? "bg-primary text-primary-foreground" : "bg-secondary/10 text-foreground"}`}>
          <input type="checkbox" checked={enabled} disabled={!canEdit} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-[var(--secondary)]" />
          {enabled ? "Ligado" : "Desligado"}
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <label className="inline-flex items-center gap-2">
          <Input
            aria-label={`Dias — ${info.name}`}
            inputMode="numeric"
            value={days}
            disabled={!canEdit}
            onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
            className="h-8 w-16 text-center"
          />
          <span className="text-card-beige-muted-foreground">{info.daysLabel}</span>
        </label>
        {info.canCreateTask ? (
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={task} disabled={!canEdit} onChange={(e) => setTask(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
            Criar tarefa para cada item
          </label>
        ) : null}
        {canEdit ? (
          <Button size="sm" onClick={save} disabled={busy || !dirty} className="ml-auto">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salvar
          </Button>
        ) : null}
        {msg ? <span className={`text-[11px] font-semibold ${msg.ok ? "text-success" : "text-destructive"}`} role="status">{msg.text}</span> : null}
      </div>
    </motion.article>
  );
}

/** Configuração dos lembretes automáticos (Etapa 6a). */
export function ReminderSettingsView({ settings, canEdit }: { settings: ReminderSetting[]; canEdit: boolean }) {
  return (
    <div className="space-y-4">
      {!canEdit ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-body-sm text-card-beige-muted-foreground">
          Você vê a configuração; quem altera é quem tem a permissão <b>“Editar dados da instituição”</b> (Administrador).
        </p>
      ) : null}
      {settings.length === 0 ? (
        <p className="card-premium rounded-2xl p-6 text-center text-body-sm text-card-beige-muted-foreground">Configuração ainda não disponível.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {settings.map((s, i) => <Row key={s.kind} s={s} canEdit={canEdit} index={i} />)}
        </div>
      )}
      <p className="text-[11px] text-card-beige-muted-foreground">
        Os lembretes são montados quando a pessoa entra no sistema no dia (um aviso por tipo, com a contagem). As tarefas criadas não se repetem
        para o mesmo item. Para avisar o cliente, use as mensagens prontas da ficha do cliente.
      </p>
    </div>
  );
}
