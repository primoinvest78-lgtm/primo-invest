"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, Loader2, LogOut, ShieldCheck, Smartphone } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { recordAccessEvent } from "@/lib/actions/access";
import { LOGO_SRC } from "@/lib/constants/brand";
import { createClient } from "@/lib/supabase/client";

type Stage = "checking" | "verify" | "enroll" | "active" | "error";

const CODE_INPUT =
  "w-full rounded-xl border border-border bg-background px-4 py-3 text-center text-2xl font-bold tracking-[0.5em] tabular-nums text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30";

/**
 * Verificação em duas etapas (Etapa 2c).
 *
 * - Quem já cadastrou o aplicativo: digita o código de 6 dígitos para
 *   liberar esta sessão (nível aal2).
 * - Quem ainda não cadastrou (obrigatório para o perfil, ou veio pelo menu
 *   com ?ativar=1): lê o QR Code no aplicativo autenticador e confirma com
 *   o primeiro código.
 *
 * O banco só entrega dados depois do código (mfa_satisfied) — esta tela
 * não é a proteção, é o caminho para passar por ela.
 */
export default function VerificacaoPage() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("checking");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [required, setRequired] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const supabase = createClient();
    (async () => {
      try {
        const wantsToActivate = new URLSearchParams(window.location.search).get("ativar") === "1";
        const [{ data: factors, error: listError }, { data: aal }, { data: status }] = await Promise.all([
          supabase.auth.mfa.listFactors(),
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase.rpc("my_mfa_status"),
        ]);
        if (listError) throw listError;
        const row = (Array.isArray(status) ? status[0] : status) as { required_by_role?: boolean } | null;
        setRequired(Boolean(row?.required_by_role));

        const verified = factors?.totp?.[0];
        if (verified) {
          setFactorId(verified.id);
          if (aal?.currentLevel === "aal2") {
            if (wantsToActivate) setStage("active");
            else router.replace("/dashboard");
            return;
          }
          setStage("verify");
          return;
        }

        // Sem aplicativo verificado: limpa cadastros que ficaram pela metade e começa um novo.
        for (const f of factors?.all ?? []) {
          if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
        const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
          factorType: "totp",
          friendlyName: `Primo Invest ${new Date().toLocaleDateString("pt-BR")} ${Math.random().toString(36).slice(2, 6)}`,
        });
        if (enrollError) throw enrollError;
        setFactorId(enrolled.id);
        setQr(enrolled.totp.qr_code);
        setSecret(enrolled.totp.secret);
        setStage("enroll");
      } catch (e) {
        console.error("[verificação] falha ao preparar:", e);
        setStage("error");
      }
    })();
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factorId || code.length !== 6) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (verifyError) {
      setError("Código inválido ou vencido. Confira a hora do celular e digite o código que está aparecendo agora.");
      setCode("");
      setBusy(false);
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }

  async function handleSignOut() {
    setBusy(true);
    await recordAccessEvent({ event: "logout", method: "none" });
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function copySecret() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-secondary px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="card-premium w-full max-w-[440px] rounded-2xl p-8"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-secondary shadow-md">
            <Image src={LOGO_SRC} alt="Primo Invest" width={64} height={64} className="object-cover" priority />
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-label font-bold uppercase text-accent">
            <ShieldCheck className="h-3.5 w-3.5" /> Segurança
          </p>
          <h1 className="mt-1 text-h2 font-heading font-bold text-foreground">Verificação em duas etapas</h1>
        </div>

        {stage === "checking" ? (
          <p className="flex items-center justify-center gap-2 text-body-sm text-card-beige-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Preparando…
          </p>
        ) : null}

        {stage === "error" ? (
          <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-body-sm font-semibold text-destructive">
            Não foi possível preparar a verificação agora. Recarregue a página. Se continuar, fale com um Administrador.
          </p>
        ) : null}

        {stage === "active" ? (
          <div className="space-y-4 text-center">
            <p className="flex items-center justify-center gap-2 text-body font-semibold text-foreground">
              <CheckCircle2 className="h-5 w-5 text-primary" /> A verificação em duas etapas está ativa nesta conta.
            </p>
            <p className="text-body-sm text-card-beige-muted-foreground">
              A cada entrada, o sistema pede o código do aplicativo. Se perder o celular, peça a um Administrador para
              zerar a verificação.
            </p>
            <Button onClick={() => router.replace("/dashboard")}>Voltar ao painel</Button>
          </div>
        ) : null}

        {stage === "verify" || stage === "enroll" ? (
          <form onSubmit={handleSubmit} className="space-y-5">
            {stage === "enroll" ? (
              <div className="space-y-4">
                <p className="text-body-sm text-card-beige-muted-foreground">
                  {required
                    ? "Seu perfil exige a verificação em duas etapas. Cadastre agora para continuar."
                    : "Proteja sua conta: além da senha, o sistema vai pedir um código do seu celular."}
                </p>
                <ol className="space-y-1.5 text-body-sm text-foreground">
                  <li>
                    <strong>1.</strong> Instale um aplicativo autenticador no celular, por exemplo{" "}
                    <strong>Google Authenticator</strong> ou <strong>Microsoft Authenticator</strong>.
                  </li>
                  <li>
                    <strong>2.</strong> No aplicativo, toque em adicionar e leia o QR Code abaixo.
                  </li>
                  <li>
                    <strong>3.</strong> Digite o código de 6 dígitos que aparecer.
                  </li>
                </ol>
                {qr ? (
                  <div className="flex justify-center">
                    {/* QR Code em SVG gerado pelo Supabase (data URL) — next/image não se aplica. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qr} alt="QR Code para o aplicativo autenticador" className="h-48 w-48 rounded-xl bg-white p-2" />
                  </div>
                ) : null}
                {secret ? (
                  <div className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-center">
                    <p className="text-caption text-card-beige-muted-foreground">Não consegue ler o QR Code? Digite esta chave no aplicativo:</p>
                    <p className="mt-1 break-all font-mono text-sm font-semibold text-foreground">{secret}</p>
                    <button type="button" onClick={copySecret} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                      <Copy className="h-3 w-3" /> {copied ? "Copiada" : "Copiar chave"}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="flex items-start gap-2 text-body-sm text-card-beige-muted-foreground">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                Abra o aplicativo autenticador no celular e digite o código de 6 dígitos da Primo Invest.
              </p>
            )}

            <div>
              <label htmlFor="mfa-code" className="mb-1.5 block text-label font-bold uppercase text-card-beige-muted-foreground">
                Código de 6 dígitos
              </label>
              <input
                id="mfa-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={CODE_INPUT}
              />
            </div>

            {error ? (
              <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-body-sm font-semibold text-destructive">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="h-11 w-full text-base font-bold" disabled={busy || code.length !== 6}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {stage === "enroll" ? "Ativar e entrar" : "Confirmar e entrar"}
            </Button>
          </form>
        ) : null}

        {stage !== "active" ? (
          <button
            type="button"
            onClick={handleSignOut}
            disabled={busy}
            className="mx-auto mt-6 flex items-center gap-1.5 text-xs font-semibold text-card-beige-muted-foreground transition-colors hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" /> Sair e entrar com outra conta
          </button>
        ) : null}
      </motion.div>
    </div>
  );
}
