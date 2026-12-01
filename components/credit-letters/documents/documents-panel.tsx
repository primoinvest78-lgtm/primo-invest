"use client";

import { Archive, ArchiveRestore, CheckCircle2, Circle, Eye, EyeOff, FileText, Upload } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  classifyCreditLetterDocument,
  linkContemplationEvidence,
  registerCreditLetterDocument,
  setContemplationStatus,
  setDocumentArchived,
  setDocumentClientVisibility,
} from "@/lib/actions/credit-letters";
import { getDocumentSignedUrl, logDocumentAccess } from "@/lib/actions/documents";
import type { CreditLetterDocument, DocumentedContemplation } from "@/lib/data/credit-letters";
import { createClient } from "@/lib/supabase/client";
import { reportActionError } from "@/lib/utils/action-error";
import { CREDIT_LETTER_DOC_TYPE_LABEL, PROTECTED_DOC_TYPES, type ChecklistItem } from "@/lib/utils/credit-letter-documents";
import { CONTEMPLATION_STATUS_LABEL, labelOf } from "@/lib/utils/credit-letter-labels";
import { formatDateTime } from "@/lib/utils/format";

const NONE = "__nenhum__";
const BTN =
  "inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary disabled:opacity-50";

function Checklist({ items }: { items: ChecklistItem[] }) {
  const missing = items.filter((i) => i.required && !i.present).length;
  return (
    <section className="card-premium rounded-2xl p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h2 font-bold text-foreground">Documentos exigidos</h2>
        <span className={`text-xs font-semibold ${missing ? "text-destructive" : "text-success"}`}>
          {missing ? `${missing} obrigatório${missing === 1 ? "" : "s"} pendente${missing === 1 ? "" : "s"}` : "Documentação completa"}
        </span>
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.type} className="flex items-center gap-2 text-sm">
            {i.present ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <Circle className={`h-4 w-4 shrink-0 ${i.required ? "text-destructive" : "text-card-beige-muted-foreground"}`} />}
            <span className="text-foreground">{i.label}</span>
            <span className="text-[11px] text-card-beige-muted-foreground">{i.required ? "obrigatório" : "conforme o caso"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function UploadForm({ organizationId, contractId }: { organizationId: string; contractId: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState(NONE);
  const [name, setName] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload() {
    const file = fileRef.current?.files?.[0];
    setError(null);
    if (!file) return setError("Escolha o arquivo.");
    if (docType === NONE) return setError("Escolha o tipo do documento.");
    setBusy(true);
    const supabase = createClient();
    const safe = file.name.replace(/[^\w.\-]+/g, "_");
    const storagePath = `${organizationId}/consorcios/${contractId}/${Date.now()}-${safe}`;
    try {
      const { error: upErr } = await supabase.storage.from("documents").upload(storagePath, file);
      if (upErr) {
        setError("Não foi possível enviar o arquivo. Tente de novo.");
        return;
      }
      const result = await registerCreditLetterDocument({
        contractId,
        name: name.trim() || file.name,
        docType,
        clientVisible: visible,
        storagePath,
        fileSize: file.size,
        mimeType: file.type || "application/octet-stream",
      });
      if (!result.ok) {
        // O registro falhou: o arquivo não fica perdido no armazenamento.
        await supabase.storage.from("documents").remove([storagePath]);
        setError(result.error);
        return;
      }
      setName("");
      setDocType(NONE);
      setVisible(false);
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch (e) {
      reportActionError(e, "Não foi possível enviar o documento. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card-premium rounded-2xl p-5">
      <h2 className="mb-3 text-h2 font-bold text-foreground">Enviar documento</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <label htmlFor="doc-tipo" className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Tipo *</label>
          <Select value={docType} onValueChange={(v) => setDocType(v ?? NONE)}>
            <SelectTrigger id="doc-tipo" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Escolha o tipo</SelectItem>
              {Object.entries(CREDIT_LETTER_DOC_TYPE_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label htmlFor="doc-nome" className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Nome (opcional)</label>
          <Input id="doc-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Usa o nome do arquivo" />
        </div>
        <div className="space-y-1">
          <label htmlFor="doc-arquivo" className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Arquivo *</label>
          <Input id="doc-arquivo" ref={fileRef} type="file" className="cursor-pointer" />
        </div>
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--primary)]" />
            Liberar ao cliente
          </label>
          <Button type="button" onClick={upload} disabled={busy} className="gap-1.5">
            <Upload className="h-4 w-4" /> {busy ? "Enviando..." : "Enviar"}
          </Button>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-card-beige-muted-foreground">
        O arquivo fica no armazenamento privado da Primo Invest; o acesso é sempre por link temporário. Por padrão nenhum documento fica visível ao cliente.
      </p>
      {error ? <p className="mt-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground" role="alert">{error}</p> : null}
    </section>
  );
}

function DocumentRow({ doc, contractId, canEdit, index }: { doc: CreditLetterDocument; contractId: string; canEdit: boolean; index: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const archived = doc.status === "archived";

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, fallback: string) {
    setBusy(true);
    try {
      const r = await fn();
      if (!r.ok) reportActionError(new Error(r.error ?? fallback), r.error ?? fallback);
      else router.refresh();
    } catch (e) {
      reportActionError(e, fallback);
    } finally {
      setBusy(false);
    }
  }

  async function open() {
    if (!doc.storagePath) return;
    try {
      const { url } = await getDocumentSignedUrl(doc.storagePath, false);
      void logDocumentAccess(doc.id, "view").catch(() => undefined);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      reportActionError(e, "Não foi possível abrir o documento.");
    }
  }

  return (
    <motion.li
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: index * 0.02 }}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/10 bg-black/5 px-3.5 py-2.5 ${archived ? "opacity-60" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <FileText className="h-4 w-4 shrink-0 text-card-beige-muted-foreground" />
        <span className="min-w-0">
          <span className="block line-clamp-2 break-words text-sm font-semibold text-foreground">{doc.name}</span>
          <span className="block text-xs text-card-beige-muted-foreground">
            {doc.docType ? CREDIT_LETTER_DOC_TYPE_LABEL[doc.docType] : "Sem tipo"} · {formatDateTime(doc.createdAt)}
            {archived ? " · arquivado" : ""}
          </span>
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${doc.clientVisible ? "border-success/35 bg-success/10 text-success" : "border-black/15 text-card-beige-muted-foreground"}`}>
          {doc.clientVisible ? "Liberado ao cliente" : "Só equipe"}
        </span>
        <button type="button" onClick={open} className={BTN}>Abrir</button>
        {canEdit && !doc.docType ? (
          <Select
            value={NONE}
            disabled={busy}
            onValueChange={(v) => v && v !== NONE && run(() => classifyCreditLetterDocument(doc.id, contractId, v), "Não foi possível classificar o documento.")}
          >
            <SelectTrigger size="sm" className="w-[190px]" aria-label={`Classificar ${doc.name}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Classificar como…</SelectItem>
              {Object.entries(CREDIT_LETTER_DOC_TYPE_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : null}
        {canEdit ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => setDocumentClientVisibility(doc.id, contractId, !doc.clientVisible), "Não foi possível alterar a visibilidade.")}
              className={BTN}
            >
              {doc.clientVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {doc.clientVisible ? "Ocultar do cliente" : "Liberar ao cliente"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => setDocumentArchived(doc.id, contractId, !archived), "Não foi possível arquivar o documento.")}
              className={BTN}
              title={doc.docType && PROTECTED_DOC_TYPES.has(doc.docType) ? "Documento de evidência: pode ser arquivado, nunca apagado" : undefined}
            >
              {archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
              {archived ? "Reativar" : "Arquivar"}
            </button>
          </>
        ) : null}
      </span>
    </motion.li>
  );
}

function EvidencePanel({ contractId, contemplation, documents, canEdit }: { contractId: string; contemplation: DocumentedContemplation; documents: CreditLetterDocument[]; canEdit: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState("");
  const active = documents.filter((d) => d.status === "active");
  const rows: { kind: "minutes" | "declaration" | "statement"; label: string; value: string | null; types: string[] }[] = [
    { kind: "minutes", label: "Ata da assembleia", value: contemplation.minutesDocumentId, types: ["ASSEMBLY_MINUTES"] },
    { kind: "declaration", label: "Declaração da administradora", value: contemplation.administratorDeclarationDocumentId, types: ["ADMINISTRATOR_DECLARATION"] },
    { kind: "statement", label: "Extrato da cota", value: contemplation.statementDocumentId, types: ["STATEMENT", "BALANCE_STATEMENT"] },
  ];

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    try {
      const r = await fn();
      if (!r.ok) reportActionError(new Error(r.error), r.error ?? "Não foi possível salvar.");
      else {
        setNotes("");
        router.refresh();
      }
    } catch (e) {
      reportActionError(e, "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card-premium rounded-2xl p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h2 font-bold text-foreground">Evidências da contemplação</h2>
        <span className="text-xs text-card-beige-muted-foreground">Situação: {labelOf(CONTEMPLATION_STATUS_LABEL, contemplation.contemplationStatus)}</span>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {rows.map((r) => {
          const options = active.filter((d) => d.docType && r.types.includes(d.docType));
          return (
            <div key={r.kind} className="space-y-1">
              <label htmlFor={`evid-${r.kind}`} className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{r.label}</label>
              <Select
                value={r.value ?? NONE}
                disabled={!canEdit || busy}
                onValueChange={(v) => run(() => linkContemplationEvidence(contractId, r.kind, !v || v === NONE ? null : v))}
              >
                <SelectTrigger id={`evid-${r.kind}`} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{options.length ? "Não vinculado" : "Envie o documento acima"}</SelectItem>
                  {options.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          );
        })}
      </div>
      {canEdit ? (
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-black/10 pt-4">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observação (obrigatória para divergência)" className="min-w-[240px] flex-1" />
          <button
            type="button"
            disabled={busy || !contemplation.administratorDeclarationDocumentId}
            onClick={() => run(() => setContemplationStatus(contractId, "CONFIRMED_BY_ADMINISTRATOR", notes))}
            className={BTN}
            title={!contemplation.administratorDeclarationDocumentId ? "Vincule antes a declaração da administradora" : undefined}
          >
            Confirmada pela administradora
          </button>
          <button type="button" disabled={busy} onClick={() => run(() => setContemplationStatus(contractId, "DIVERGENT", notes))} className={BTN}>
            Registrar divergência
          </button>
        </div>
      ) : null}
      <p className="mt-2 text-[11px] text-card-beige-muted-foreground">
        A situação da validação é calculada sozinha: ata + declaração → <em>Em validação</em>; transferência confirmada com evidência →{" "}
        <em>Transferência confirmada</em>. A aprovação da transferência é registrada na página Transferências.
      </p>
    </section>
  );
}

export function DocumentsPanel({
  organizationId,
  contractId,
  documents,
  checklist,
  contemplation,
  canEdit,
}: {
  organizationId: string;
  contractId: string;
  documents: CreditLetterDocument[];
  checklist: ChecklistItem[];
  contemplation: DocumentedContemplation | null;
  canEdit: boolean;
}) {
  return (
    <div className="space-y-4">
      <Checklist items={checklist} />
      {canEdit ? <UploadForm organizationId={organizationId} contractId={contractId} /> : null}
      {contemplation ? <EvidencePanel contractId={contractId} contemplation={contemplation} documents={documents} canEdit={canEdit} /> : null}
      <section className="card-premium rounded-2xl p-5">
        <h2 className="mb-3 text-h2 font-bold text-foreground">Documentos da carta</h2>
        {documents.length === 0 ? (
          <p className="text-sm text-card-beige-muted-foreground">Nenhum documento enviado ainda.</p>
        ) : (
          <ul className="space-y-2">
            {documents.map((d, i) => <DocumentRow key={d.id} doc={d} contractId={contractId} canEdit={canEdit} index={i} />)}
          </ul>
        )}
      </section>
    </div>
  );
}
