"use client";

import { Loader2, MonitorSmartphone, Power, RefreshCw } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { fetchMemberSessions, revokeMemberSessions, type MemberSession } from "@/lib/actions/sessions";
import { actionErrorMessage } from "@/lib/utils/action-error";
import { formatDateTime, formatRelativeTime } from "@/lib/utils/format";
import { describeUserAgent } from "@/lib/utils/user-agent";

const STATUS_LABEL: Record<string, string> = {
  active: "Ativo",
  inactive: "Inativo",
  invited: "Convite pendente",
  suspended: "Suspenso",
  revoked: "Revogado",
};

type Pending = { userId: string; sessionId: string | null; label: string } | null;

/**
 * Sessões ativas (Etapa 2b): cada aparelho conectado da equipe e dos
 * clientes. O Administrador encerra um aparelho ou todos de uma pessoa;
 * a confirmação é feita na própria tela (sem janela do navegador).
 */
export function ActiveSessions({ canManage }: { canManage: boolean }) {
  const [sessions, setSessions] = useState<MemberSession[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [loading, startLoading] = useTransition();
  const [revoking, startRevoking] = useTransition();

  const load = useCallback(() => {
    startLoading(async () => {
      try {
        setError(null);
        setSessions(await fetchMemberSessions());
      } catch (e) {
        setError(actionErrorMessage(e, "Não foi possível carregar as sessões."));
      } finally {
        setLoaded(true);
      }
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const people = useMemo(() => {
    const map = new Map<string, { userId: string; name: string; kind: MemberSession["personKind"]; status: string; items: MemberSession[] }>();
    for (const s of sessions) {
      const p = map.get(s.userId) ?? { userId: s.userId, name: s.personName, kind: s.personKind, status: s.memberStatus, items: [] };
      p.items.push(s);
      map.set(s.userId, p);
    }
    // Quem não está ativo e ainda tem aparelho conectado aparece primeiro.
    return [...map.values()].sort((a, b) =>
      (a.status === "active" ? 1 : 0) - (b.status === "active" ? 1 : 0) || a.name.localeCompare(b.name, "pt-BR"),
    );
  }, [sessions]);

  const inactiveWithSessions = people.filter((p) => p.status !== "active").length;

  function confirmRevoke() {
    if (!pending) return;
    const target = pending;
    startRevoking(async () => {
      try {
        setError(null);
        const n = await revokeMemberSessions({ userId: target.userId, sessionId: target.sessionId });
        setNotice(
          n === 0
            ? "Nenhuma sessão foi encerrada."
            : `${n} ${n === 1 ? "sessão encerrada" : "sessões encerradas"}. O aparelho sai em até 1 hora, quando vencer a autorização que já estava com ele.`,
        );
        setPending(null);
        load();
      } catch (e) {
        setError(actionErrorMessage(e, "Não foi possível encerrar a sessão."));
        setPending(null);
      }
    });
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="card-premium rounded-2xl p-5 md:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Segurança</p>
          <h3 className="mt-0.5 flex items-center gap-2 text-h2 font-bold text-foreground">
            <MonitorSmartphone className="h-5 w-5 text-primary" /> Sessões ativas
          </h3>
          <p className="mt-1 max-w-2xl text-body-sm text-card-beige-muted-foreground">
            Cada linha é um aparelho conectado. {canManage ? "Você pode encerrar um aparelho ou todos de uma pessoa." : "Só o Administrador encerra sessões."}{" "}
            Ao encerrar, o aparelho não consegue renovar o acesso e sai em até 1 hora.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Aparelhos conectados</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">
              <AnimatedNumber value={String(sessions.length)} />
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Atualizar
          </Button>
        </div>
      </div>

      {inactiveWithSessions > 0 ? (
        <p className="mt-4 rounded-xl border border-warning/50 bg-warning/10 px-4 py-2.5 text-body-sm text-foreground">
          <strong>Atenção:</strong> {inactiveWithSessions} {inactiveWithSessions === 1 ? "pessoa sem acesso ativo ainda tem" : "pessoas sem acesso ativo ainda têm"}{" "}
          aparelho conectado. Ela não vê dados (o banco bloqueia), mas vale encerrar.
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="mt-4 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-body-sm font-semibold text-foreground">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p>
      ) : null}

      {pending ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-destructive/50 bg-destructive/10 px-4 py-3">
          <p className="text-body-sm text-foreground">
            Encerrar <strong>{pending.label}</strong>?
          </p>
          <div className="flex gap-2">
            <Button variant="destructive" size="sm" onClick={confirmRevoke} disabled={revoking}>
              {revoking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
              Confirmar
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPending(null)} disabled={revoking}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {!loaded ? (
        <p className="mt-6 flex items-center gap-2 text-body-sm text-card-beige-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </p>
      ) : people.length === 0 ? (
        <p className="mt-6 rounded-xl border border-border bg-muted/40 px-4 py-6 text-center text-body-sm text-card-beige-muted-foreground">
          Nenhuma sessão aberta.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {people.map((p, i) => {
            const others = p.items.filter((s) => !s.isCurrent).length;
            return (
              <motion.div
                key={p.userId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(i * 0.04, 0.3) }}
                className={[
                  "rounded-xl border px-4 py-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
                  p.status !== "active" ? "border-warning/50 bg-warning/5" : "border-border",
                ].join(" ")}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{p.name}</p>
                    <p className="text-caption text-card-beige-muted-foreground">
                      {p.kind === "equipe" ? "Equipe" : "Cliente"} · {STATUS_LABEL[p.status] ?? p.status} · {p.items.length}{" "}
                      {p.items.length === 1 ? "aparelho" : "aparelhos"}
                    </p>
                  </div>
                  {canManage && others > 0 ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPending({ userId: p.userId, sessionId: null, label: `todas as sessões de ${p.name}${p.items.some((s) => s.isCurrent) ? " (menos a que você está usando)" : ""}` })
                      }
                    >
                      <Power className="h-3.5 w-3.5" /> Encerrar todas
                    </Button>
                  ) : null}
                </div>
                <ul className="mt-2 divide-y divide-border/60">
                  {p.items.map((s) => (
                    <li key={s.sessionId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="text-foreground">
                          {describeUserAgent(s.userAgent)}
                          {s.isCurrent ? (
                            <span className="ml-2 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-semibold">Esta sessão</span>
                          ) : null}
                        </p>
                        <p className="text-caption text-card-beige-muted-foreground">
                          IP {s.ipAddress ?? "—"} · desde {formatDateTime(s.createdAt)} · última atividade {formatRelativeTime(s.lastActivity)}
                        </p>
                      </div>
                      {canManage && !s.isCurrent ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setPending({ userId: p.userId, sessionId: s.sessionId, label: `a sessão de ${p.name} (${describeUserAgent(s.userAgent)})` })}
                        >
                          Encerrar
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.section>
  );
}
