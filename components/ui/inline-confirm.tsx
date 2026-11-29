"use client";

import { useState, type ReactNode } from "react";

/**
 * Botão de excluir/remover com confirmação NA PRÓPRIA TELA. Substitui o
 * window.confirm do navegador, que alguns navegadores e janelas bloqueiam —
 * e aí o botão parecia não fazer nada.
 */
export function InlineConfirm({
  ariaLabel,
  message,
  confirmLabel = "Excluir",
  onConfirm,
  className,
  disabled,
  children,
}: {
  ariaLabel: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  className?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  if (open) {
    return (
      <span role="alertdialog" aria-label={message} className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs">
        <span className="font-semibold text-foreground">{message}</span>
        <button
          type="button"
          autoFocus
          onClick={() => {
            setOpen(false);
            void onConfirm();
          }}
          className="rounded-md bg-destructive px-2 py-0.5 font-bold text-white transition-opacity hover:opacity-90"
        >
          {confirmLabel}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-border bg-card px-2 py-0.5 font-semibold text-foreground">
          Cancelar
        </button>
      </span>
    );
  }

  return (
    <button type="button" aria-label={ariaLabel} title={ariaLabel} disabled={disabled} onClick={() => setOpen(true)} className={className}>
      {children}
    </button>
  );
}
