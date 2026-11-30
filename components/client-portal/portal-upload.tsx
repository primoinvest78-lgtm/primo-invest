"use client";

import { CheckCircle2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { submitPortalDocument } from "@/lib/actions/client-portal";
import { createClient } from "@/lib/supabase/client";

const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx";

function safeName(name: string) {
  const base = name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-");
  return base.slice(-120) || "arquivo";
}

/**
 * Envio de documento pelo cliente (Etapa 7b). O arquivo sobe direto para a
 * pasta dele no Cofre; depois o banco registra o envio e avisa a equipe, que
 * confere e aceita ou recusa.
 */
export function PortalUpload({
  prefix,
  requestId = null,
  contractId = null,
  defaultTitle = "",
  askTitle = false,
  label = "Enviar documento",
}: {
  prefix: string;
  requestId?: string | null;
  contractId?: string | null;
  defaultTitle?: string;
  askTitle?: boolean;
  label?: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(defaultTitle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setDone(null);
    if (file.size > MAX_BYTES) {
      setError("O arquivo passa de 20 MB. Envie uma versão menor.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    const name = (askTitle ? title.trim() : "") || defaultTitle || file.name;
    if (askTitle && name.length < 2) {
      setError("Diga do que se trata o documento.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const path = `${prefix}${Date.now()}-${safeName(file.name)}`;
      const { error: upErr } = await supabase.storage.from("documents").upload(path, file, { contentType: file.type || undefined });
      if (upErr) {
        setError("O arquivo não subiu. Confira a internet e tente de novo.");
        return;
      }
      const r = await submitPortalDocument({
        storagePath: path,
        title: name,
        fileName: file.name,
        mimeType: file.type || null,
        fileSize: file.size,
        requestId,
        contractId,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setDone(r.message ?? "Documento enviado.");
      setTitle(defaultTitle);
      router.refresh();
    } catch {
      setError("Não foi possível enviar agora. Tente de novo.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      {askTitle ? (
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder="Do que se trata? Ex.: comprovante de residência"
          className="h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-foreground outline-none focus:border-primary"
        />
      ) : null}
      <input ref={inputRef} type="file" accept={ACCEPT} className="sr-only" onChange={onFile} aria-label={label} />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60"
      >
        <Upload className="h-4 w-4" /> {busy ? "Enviando…" : label}
      </button>
      <p className="text-[11px] text-card-beige-muted-foreground">PDF, foto ou Word, até 20 MB.</p>
      {error ? <p className="text-xs font-semibold text-destructive" role="alert">{error}</p> : null}
      {done ? (
        <p className="flex items-center gap-1.5 text-xs font-semibold text-success" role="status">
          <CheckCircle2 className="h-3.5 w-3.5" /> {done}
        </p>
      ) : null}
    </div>
  );
}
