"use client";

import { AlertTriangle, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { ACTION_ERROR_EVENT, actionErrorMessage } from "@/lib/utils/action-error";

const GENERIC = "Não foi possível concluir a ação. Confira se a alteração aparece na tela e tente de novo.";
const AUTO_HIDE_MS = 8000;

type Notice = { id: number; message: string };

/**
 * Aviso global de falha. Antes dele, uma ação do servidor que falhava
 * dentro de um botão sumia em silêncio: nada mudava e ninguém era avisado.
 *  - recebe os avisos enviados por `reportActionError`;
 *  - é a rede de segurança para qualquer promessa rejeitada sem tratamento.
 */
export function ActionErrorToaster() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const nextId = useRef(1);

  useEffect(() => {
    function push(message: string) {
      const id = nextId.current++;
      setNotices((current) => {
        // Mesmo aviso repetido não empilha.
        if (current.some((n) => n.message === message)) return current;
        return [...current.slice(-2), { id, message }];
      });
      window.setTimeout(() => setNotices((current) => current.filter((n) => n.id !== id)), AUTO_HIDE_MS);
    }

    function onReported(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      push(typeof detail === "string" && detail ? detail : GENERIC);
    }

    function onUnhandled(event: PromiseRejectionEvent) {
      const reason = event.reason;
      // Navegação do Next (redirect/notFound) usa rejeições internas — não são falhas.
      if (reason && typeof reason === "object" && "digest" in reason) {
        const digest = String((reason as { digest: unknown }).digest);
        if (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK") || digest === "NEXT_NOT_FOUND") return;
      }
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      console.error("[ação] falha sem tratamento:", reason);
      push(actionErrorMessage(reason, GENERIC));
    }

    window.addEventListener(ACTION_ERROR_EVENT, onReported);
    window.addEventListener("unhandledrejection", onUnhandled);
    return () => {
      window.removeEventListener(ACTION_ERROR_EVENT, onReported);
      window.removeEventListener("unhandledrejection", onUnhandled);
    };
  }, []);

  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2 px-4"
    >
      <AnimatePresence>
        {notices.map((notice) => (
          <motion.div
            key={notice.id}
            role="alert"
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            whileHover={{ scale: 1.01 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-destructive/30 bg-card p-4 shadow-card"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <p className="flex-1 text-body-sm text-foreground">{notice.message}</p>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setNotices((current) => current.filter((n) => n.id !== notice.id))}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
