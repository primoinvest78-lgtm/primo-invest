"use client";

import { FileText } from "lucide-react";
import { useState } from "react";

import { getPortalDocumentUrl } from "@/lib/actions/client-portal";

export function PortalDocumentButton({ documentId, name }: { documentId: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function open() {
    setBusy(true);
    setError(null);
    try {
      const r = await getPortalDocumentUrl(documentId);
      if (r.ok) window.open(r.url, "_blank", "noopener,noreferrer");
      else setError(r.error);
    } catch {
      setError("Não foi possível abrir o documento.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={open}
        disabled={busy}
        aria-label={`Abrir ${name}`}
        className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary disabled:opacity-50"
      >
        <FileText className="h-3.5 w-3.5" /> {busy ? "Abrindo…" : "Abrir"}
      </button>
      {error ? <span className="mt-1 text-[11px] text-destructive" role="alert">{error}</span> : null}
    </span>
  );
}
