"use client";

import { KeyRound, Loader2, LogIn, LogOut, ShieldAlert } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState, useTransition } from "react";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchAccessEvents, type AccessEventRow } from "@/lib/actions/access";
import type { AccessEventKind } from "@/lib/access/record";
import type { OrgMember } from "@/lib/admin/types";
import { actionErrorMessage } from "@/lib/utils/action-error";
import { formatDateTime } from "@/lib/utils/format";
import { describeUserAgent } from "@/lib/utils/user-agent";

const ALL = "all";

const EVENT_LABEL: Record<AccessEventKind, string> = {
  login: "Entrada",
  logout: "Saída",
  login_failed: "Falha de senha",
  password_recovery: "Recuperação de senha",
  link_login: "Entrada por link",
};

const EVENT_STYLE: Record<AccessEventKind, string> = {
  login: "border-primary/40 bg-primary/10 text-foreground",
  logout: "border-border bg-muted/40 text-card-beige-muted-foreground",
  login_failed: "border-destructive/40 bg-destructive/10 text-destructive",
  password_recovery: "border-warning/40 bg-warning/10 text-foreground",
  link_login: "border-accent/40 bg-accent/10 text-foreground",
};

const METHOD_LABEL: Record<string, string> = {
  password: "E-mail e senha",
  google: "Google",
  link: "Link por e-mail",
  none: "—",
};

const KIND_LABEL: Record<AccessEventRow["personKind"], string> = {
  equipe: "Equipe",
  cliente: "Cliente",
  desconhecido: "Não identificado",
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Histórico de acessos (Etapa 2a): quem entrou, saiu ou errou a senha,
 * quando, por qual meio, de qual navegador e endereço. Só leitura — o
 * registro não pode ser editado nem apagado (migration 20261128110000).
 */
export function AccessHistory({ members }: { members: OrgMember[] }) {
  const [userId, setUserId] = useState(ALL);
  const [event, setEvent] = useState(ALL);
  const [rows, setRows] = useState<AccessEventRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  // Hora de referência dos indicadores: capturada quando os dados chegam.
  const [now, setNow] = useState(0);
  const [loading, startLoading] = useTransition();

  useEffect(() => {
    startLoading(async () => {
      try {
        setError(null);
        const data = await fetchAccessEvents({
          userId: userId === ALL ? null : userId,
          event: event === ALL ? null : (event as AccessEventKind),
        });
        setRows(data);
        setNow(Date.now());
      } catch (e) {
        setError(actionErrorMessage(e, "Não foi possível carregar o histórico de acessos."));
      } finally {
        setLoaded(true);
      }
    });
  }, [userId, event]);

  const kpis = useMemo(() => {
    const last24 = rows.filter((r) => now - new Date(r.createdAt).getTime() <= DAY_MS);
    const last7 = rows.filter((r) => now - new Date(r.createdAt).getTime() <= 7 * DAY_MS);
    return {
      logins24: last24.filter((r) => r.event === "login" || r.event === "link_login").length,
      failures24: last24.filter((r) => r.event === "login_failed").length,
      people7: new Set(last7.filter((r) => r.userId).map((r) => r.userId)).size,
    };
  }, [rows, now]);

  const memberOptions = useMemo(
    () => [...members].sort((a, b) => (a.fullName ?? "").localeCompare(b.fullName ?? "", "pt-BR")),
    [members],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: "Entradas nas últimas 24 horas", value: kpis.logins24, icon: LogIn, tone: "text-foreground" },
          {
            label: "Falhas de senha nas últimas 24 horas",
            value: kpis.failures24,
            icon: ShieldAlert,
            tone: kpis.failures24 > 0 ? "text-destructive" : "text-foreground",
          },
          { label: "Pessoas que entraram em 7 dias", value: kpis.people7, icon: KeyRound, tone: "text-foreground" },
        ].map((k, i) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.06 }}
            className="card-premium rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5"
          >
            <div className="flex items-center gap-2">
              <k.icon className="h-4 w-4 text-primary" />
              <p className="text-label font-bold uppercase text-card-beige-muted-foreground">{k.label}</p>
            </div>
            <p className={`mt-2 text-2xl font-bold tabular-nums ${k.tone}`}>
              <AnimatedNumber value={String(k.value)} />
            </p>
          </motion.div>
        ))}
      </div>

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.15 }}
        className="card-premium rounded-2xl p-5 md:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Segurança</p>
            <h3 className="mt-0.5 text-h2 font-bold text-foreground">Histórico de acessos</h3>
            <p className="mt-1 max-w-2xl text-body-sm text-card-beige-muted-foreground">
              Entradas, saídas e falhas de senha da equipe e dos clientes da Área do Cliente. O registro não pode ser
              editado nem apagado. Mostra os 300 eventos mais recentes do filtro escolhido.
            </p>
          </div>
          <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-2">
            <Select value={userId} onValueChange={(v) => setUserId(String(v ?? ALL))}>
              <SelectTrigger className="w-full sm:w-56" aria-label="Filtrar por pessoa">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas as pessoas</SelectItem>
                {memberOptions.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {m.fullName || m.email || "Sem nome"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={event} onValueChange={(v) => setEvent(String(v ?? ALL))}>
              <SelectTrigger className="w-full sm:w-48" aria-label="Filtrar por evento">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos os eventos</SelectItem>
                {(Object.keys(EVENT_LABEL) as AccessEventKind[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {EVENT_LABEL[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {error ? (
          <p className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">
            {error}
          </p>
        ) : null}

        {!loaded || (loading && rows.length === 0) ? (
          <p className="mt-6 flex items-center gap-2 text-body-sm text-card-beige-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </p>
        ) : rows.length === 0 ? (
          <p className="mt-6 rounded-xl border border-border bg-muted/40 px-4 py-6 text-center text-body-sm text-card-beige-muted-foreground">
            Nenhum acesso registrado com este filtro. O histórico começou a ser gravado em 28/11/2026.
          </p>
        ) : (
          <div className={`mt-4 overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`}>
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-label font-bold uppercase text-card-beige-muted-foreground">
                  <th className="py-2 pr-3">Quando</th>
                  <th className="py-2 pr-3">Pessoa</th>
                  <th className="py-2 pr-3">Evento</th>
                  <th className="py-2 pr-3">Meio</th>
                  <th className="py-2 pr-3">Navegador</th>
                  <th className="py-2">Endereço (IP)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/60 transition-colors hover:bg-primary/5">
                    <td className="py-2.5 pr-3 tabular-nums text-foreground">{formatDateTime(r.createdAt)}</td>
                    <td className="py-2.5 pr-3">
                      <span className="block font-semibold text-foreground">{r.personName}</span>
                      <span className="block text-caption text-card-beige-muted-foreground">
                        {KIND_LABEL[r.personKind]}
                        {r.email && r.email !== r.personName ? ` · ${r.email}` : ""}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${EVENT_STYLE[r.event]}`}>
                        {r.event === "logout" ? <LogOut className="h-3 w-3" /> : null}
                        {EVENT_LABEL[r.event]}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-card-beige-muted-foreground">{METHOD_LABEL[r.method] ?? r.method}</td>
                    <td className="py-2.5 pr-3 text-card-beige-muted-foreground">{describeUserAgent(r.userAgent)}</td>
                    <td className="py-2.5 tabular-nums text-card-beige-muted-foreground">{r.ipAddress ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.section>
    </div>
  );
}
