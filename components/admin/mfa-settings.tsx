"use client";

import Link from "next/link";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { fetchMfaOverview, resetMemberMfa, setMfaRequirement, type MfaOverview } from "@/lib/actions/mfa";
import type { OrgMember } from "@/lib/admin/types";
import { actionErrorMessage } from "@/lib/utils/action-error";
import { formatDate, formatDateTime } from "@/lib/utils/format";

const ROLE_LABEL: Record<string, string> = {
  admin: "Administrador",
  manager: "Gestor",
  advisor: "Assessor",
  operations: "Operacional",
  finance: "Financeiro",
  compliance: "Compliance",
  viewer: "Visualizador",
};

type Pending = { kind: "toggle"; enable: boolean } | { kind: "reset"; userId: string; name: string } | null;

/**
 * Verificação em duas etapas na Administração (Etapa 2c): quem já ativou,
 * a chave que torna obrigatória para Administrador e Gestor e o "zerar"
 * para quem perdeu o celular. Confirmação na própria tela.
 */
export function MfaSettings({ members, canManage }: { members: OrgMember[]; canManage: boolean }) {
  const [data, setData] = useState<MfaOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();

  const load = useCallback(() => {
    startLoading(async () => {
      try {
        setError(null);
        setData(await fetchMfaOverview());
      } catch (e) {
        setError(actionErrorMessage(e, "Não foi possível carregar a verificação em duas etapas."));
      }
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function confirm() {
    if (!pending) return;
    const p = pending;
    startSaving(async () => {
      try {
        setError(null);
        if (p.kind === "toggle") {
          await setMfaRequirement(p.enable);
          setNotice(
            p.enable
              ? "Pronto: Administrador e Gestor agora precisam do código a cada entrada. Quem ainda não cadastrou o aplicativo será levado a cadastrar."
              : "A exigência foi desligada. Quem já ativou continua usando o código.",
          );
        } else {
          await resetMemberMfa(p.userId);
          setNotice(`A verificação de ${p.name} foi zerada. Na próxima entrada, ${p.name} cadastra o aplicativo de novo (se for obrigatório para o perfil) ou entra só com a senha.`);
        }
        setPending(null);
        load();
      } catch (e) {
        setError(actionErrorMessage(e, "Não foi possível concluir."));
        setPending(null);
      }
    });
  }

  const statusById = new Map((data?.members ?? []).map((m) => [m.userId, m]));
  const team = [...members].filter((m) => m.status === "active").sort((a, b) => (a.fullName ?? a.email).localeCompare(b.fullName ?? b.email, "pt-BR"));
  const withFactor = team.filter((m) => statusById.get(m.userId)?.hasFactor).length;
  const canEnable = Boolean(data?.currentUserHasFactor && data.currentSessionVerified);

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="card-premium rounded-2xl p-5 md:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Segurança</p>
          <h3 className="mt-0.5 flex items-center gap-2 text-h2 font-bold text-foreground">
            <ShieldCheck className="h-5 w-5 text-primary" /> Verificação em duas etapas
          </h3>
          <p className="mt-1 max-w-2xl text-body-sm text-card-beige-muted-foreground">
            Além da senha, um código de 6 dígitos do aplicativo autenticador do celular. Quem ativa passa a precisar do
            código a cada entrada. Cada pessoa ativa a sua pelo menu do usuário (canto superior direito) →{" "}
            <Link href="/verificacao?ativar=1" className="font-semibold text-accent hover:underline">
              Verificação em duas etapas
            </Link>
            .
          </p>
        </div>
        {loading && !data ? <Loader2 className="h-4 w-4 animate-spin text-card-beige-muted-foreground" /> : null}
      </div>

      {data ? (
        <div
          className={[
            "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 px-4 py-3",
            data.required ? "border-primary/50 bg-primary/10" : "border-warning/50 bg-warning/10",
          ].join(" ")}
        >
          <div className="min-w-0">
            <p className="font-semibold text-foreground">
              {data.required ? "Obrigatória para Administrador e Gestor" : "Opcional para todos (ainda não é obrigatória)"}
            </p>
            <p className="text-caption text-card-beige-muted-foreground">
              {withFactor} de {team.length} {team.length === 1 ? "pessoa ativa já ativou" : "pessoas ativas já ativaram"}.
              {data.updatedByName ? ` Última mudança por ${data.updatedByName} em ${formatDateTime(data.updatedAt)}.` : ""}
            </p>
          </div>
          {canManage ? (
            data.required ? (
              <Button variant="outline" size="sm" onClick={() => setPending({ kind: "toggle", enable: false })}>
                <ShieldOff className="h-3.5 w-3.5" /> Desligar exigência
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => setPending({ kind: "toggle", enable: true })}
                disabled={!canEnable}
                title={canEnable ? undefined : "Ative a sua verificação e entre com o código antes de exigir dos outros."}
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Exigir de Administrador e Gestor
              </Button>
            )
          ) : null}
        </div>
      ) : null}

      {data && canManage && !data.required && !canEnable ? (
        <p className="mt-2 text-caption text-card-beige-muted-foreground">
          Para ligar a exigência, primeiro ative a sua verificação e entre com o código. Assim ninguém fica trancado do
          lado de fora.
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
            {pending.kind === "toggle"
              ? pending.enable
                ? "Exigir o código de todo Administrador e Gestor? Quem ainda não ativou será levado a ativar na próxima página que abrir."
                : "Desligar a exigência? Quem já ativou continua usando o código."
              : `Zerar a verificação de ${pending.name}? Use quando a pessoa perdeu ou trocou de celular.`}
          </p>
          <div className="flex gap-2">
            <Button variant={pending.kind === "toggle" && pending.enable ? "default" : "destructive"} size="sm" onClick={confirm} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Confirmar
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPending(null)} disabled={saving}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {data ? (
        <ul className="mt-4 divide-y divide-border/60">
          {team.map((m) => {
            const st = statusById.get(m.userId);
            const name = m.fullName || m.email;
            const isMe = m.userId === data.currentUserId;
            return (
              <li key={m.userId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm transition-colors hover:bg-primary/5">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {name}
                    {isMe ? <span className="ml-2 text-xs font-normal text-card-beige-muted-foreground">(você)</span> : null}
                  </p>
                  <p className="text-caption text-card-beige-muted-foreground">{ROLE_LABEL[m.role] ?? m.role}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={[
                      "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                      st?.hasFactor ? "border-primary/40 bg-primary/10 text-foreground" : "border-border bg-muted/40 text-card-beige-muted-foreground",
                    ].join(" ")}
                  >
                    {st?.hasFactor ? `Ativa desde ${formatDate(st.since)}` : "Não ativada"}
                  </span>
                  {canManage && st?.hasFactor && !isMe ? (
                    <Button variant="ghost" size="sm" onClick={() => setPending({ kind: "reset", userId: m.userId, name })}>
                      Zerar
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </motion.section>
  );
}
