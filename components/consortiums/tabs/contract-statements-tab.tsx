"use client";

import { FileText, History, Plus, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { recordStatement } from "@/lib/actions/credit-letters";
import type { ContractDocument } from "@/lib/data/consortiums";
import type { CreditLetterStatement } from "@/lib/data/credit-letters";
import { reportActionError } from "@/lib/utils/action-error";
import {
  STATEMENT_CONFIDENCE_CLASS,
  STATEMENT_CONFIDENCE_LABEL,
  STATEMENT_SOURCE_LABEL,
} from "@/lib/utils/credit-letter-labels";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { formatCurrencyBRL, formatDate, formatDateTime } from "@/lib/utils/format";
import { parseNumberBR } from "@/lib/utils/parse-number-br";

const MONEY_FIELDS: [keyof CreditLetterStatement, string][] = [
  ["contractedCredit", "Crédito contratado"],
  ["updatedCredit", "Crédito atualizado"],
  ["totalPaid", "Total pago"],
  ["outstandingBalance", "Saldo devedor"],
  ["futureInstallmentsAmount", "Parcelas futuras"],
  ["installmentAmount", "Parcela atual"],
  ["bidAmount", "Lance"],
  ["embeddedBidAmount", "Lance embutido"],
  ["netAvailableEstimate", "Líquido estimado (informado)"],
];
const COUNT_FIELDS: [keyof CreditLetterStatement, string][] = [
  ["totalInstallments", "Parcelas no plano"],
  ["paidInstallments", "Parcelas pagas"],
  ["openInstallments", "Parcelas em aberto"],
  ["overdueInstallments", "Parcelas vencidas"],
];

function StatementCard({
  statement,
  index,
  onCorrect,
  canEdit,
}: {
  statement: CreditLetterStatement;
  index: number;
  onCorrect: (s: CreditLetterStatement) => void;
  canEdit: boolean;
}) {
  const superseded = Boolean(statement.supersededBy);
  const values = [
    ...MONEY_FIELDS.filter(([k]) => statement[k] !== null).map(([k, label]) => [label, formatCurrencyBRL(statement[k] as number)]),
    ...COUNT_FIELDS.filter(([k]) => statement[k] !== null).map(([k, label]) => [label, String(statement[k])]),
  ];
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.03 }}
      whileHover={{ y: -1 }}
      className={`card-premium rounded-2xl p-4 md:p-5 ${superseded ? "opacity-60" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">Referência: {formatDate(statement.referenceDate)}</p>
          <p className="text-xs text-card-beige-muted-foreground">
            {STATEMENT_SOURCE_LABEL[statement.source] ?? statement.source}
            {statement.sourceDetails ? ` · ${statement.sourceDetails}` : ""} · registrado em {formatDateTime(statement.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATEMENT_CONFIDENCE_CLASS[statement.confidence] ?? ""}`}>
            {STATEMENT_CONFIDENCE_LABEL[statement.confidence] ?? statement.confidence}
          </span>
          {superseded ? (
            <span className="rounded-full border border-black/15 px-2.5 py-0.5 text-[11px] font-semibold text-card-beige-muted-foreground">
              Substituído por correção
            </span>
          ) : canEdit ? (
            <button
              type="button"
              onClick={() => onCorrect(statement)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-black/5"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Corrigir
            </button>
          ) : null}
        </div>
      </div>

      {statement.correctsStatementId ? (
        <p className="mt-3 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
          <strong>Correção de um extrato anterior.</strong> Motivo: {statement.correctionReason}
        </p>
      ) : null}

      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {values.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-foreground">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-card-beige-muted-foreground">
        {statement.evidenceDocumentName ? (
          <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> {statement.evidenceDocumentName}</span>
        ) : (
          <span>Sem documento comprobatório</span>
        )}
        {statement.notes ? <span>· {statement.notes}</span> : null}
      </div>
    </motion.li>
  );
}

function numberOrNull(form: FormData, name: string): number | null {
  return parseNumberBR(String(form.get(name) ?? ""));
}

function StatementDialog({
  open,
  onOpenChange,
  contractId,
  documents,
  correcting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contractId: string;
  documents: ContractDocument[];
  correcting: CreditLetterStatement | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState(correcting?.source ?? "ADMINISTRATOR_STATEMENT");
  const [confidence, setConfidence] = useState(correcting?.confidence ?? "CONFIRMED");
  const [evidence, setEvidence] = useState(correcting?.evidenceDocumentId ?? "none");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const form = new FormData(event.currentTarget);
      const result = await recordStatement({
        contractId,
        referenceDate: String(form.get("referenceDate") ?? ""),
        source,
        sourceDetails: String(form.get("sourceDetails") ?? ""),
        confidence,
        contractedCredit: numberOrNull(form, "contractedCredit"),
        updatedCredit: numberOrNull(form, "updatedCredit"),
        totalPaid: numberOrNull(form, "totalPaid"),
        outstandingBalance: numberOrNull(form, "outstandingBalance"),
        futureInstallmentsAmount: numberOrNull(form, "futureInstallmentsAmount"),
        installmentAmount: numberOrNull(form, "installmentAmount"),
        totalInstallments: numberOrNull(form, "totalInstallments"),
        paidInstallments: numberOrNull(form, "paidInstallments"),
        openInstallments: numberOrNull(form, "openInstallments"),
        overdueInstallments: numberOrNull(form, "overdueInstallments"),
        bidAmount: numberOrNull(form, "bidAmount"),
        embeddedBidAmount: numberOrNull(form, "embeddedBidAmount"),
        netAvailableEstimate: numberOrNull(form, "netAvailableEstimate"),
        evidenceDocumentId: evidence === "none" ? null : evidence,
        correctsStatementId: correcting?.id ?? null,
        correctionReason: String(form.get("correctionReason") ?? ""),
        notes: String(form.get("notes") ?? ""),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      router.refresh();
    } catch (e) {
      reportActionError(e, "Não foi possível registrar o extrato. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  const v = (k: keyof CreditLetterStatement) => (correcting && correcting[k] !== null ? String(correcting[k]) : "");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{correcting ? "Corrigir extrato" : "Registrar extrato"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          <p className="text-xs text-card-beige-muted-foreground">
            O histórico não é sobrescrito: {correcting ? "a correção vira um novo registro e o anterior fica guardado como substituído." : "cada extrato fica guardado com data, fonte e documento."}{" "}
            Preencha só os valores que constam na fonte.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Data de referência *">
              <Input name="referenceDate" type="date" required max={todayInBrasilia()} defaultValue={correcting?.referenceDate ?? todayInBrasilia()} />
            </Field>
            <Field label="Fonte *">
              <Select value={source} onValueChange={(x) => setSource(x ?? "ADMINISTRATOR_STATEMENT")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(STATEMENT_SOURCE_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Grau de confirmação *">
              <Select value={confidence} onValueChange={(x) => setConfidence(x ?? "CONFIRMED")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(STATEMENT_CONFIDENCE_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Input name="sourceDetails" placeholder="Detalhe da fonte (ex: extrato nº, protocolo, portal consultado)" defaultValue={correcting?.sourceDetails ?? ""} />

          <div className="space-y-2 border-t border-black/10 pt-4">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Valores (R$)</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {MONEY_FIELDS.map(([k, label]) => (
                <Field key={k} label={label}>
                  <Input name={k} inputMode="decimal" placeholder="0,00" defaultValue={v(k)} />
                </Field>
              ))}
            </div>
            <p className="text-[11px] text-card-beige-muted-foreground">
              O líquido estimado é o valor informado pela fonte; o sistema não calcula o líquido por conta própria.
            </p>
          </div>

          <div className="space-y-2 border-t border-black/10 pt-4">
            <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Parcelas</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {COUNT_FIELDS.map(([k, label]) => (
                <Field key={k} label={label}>
                  <Input name={k} type="number" min={0} step={1} defaultValue={v(k)} />
                </Field>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-black/10 pt-4">
            <Field label="Documento comprobatório">
              <Select value={evidence} onValueChange={(x) => setEvidence(x ?? "none")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem documento</SelectItem>
                  {documents.map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {evidence === "none" ? (
              <p className="text-[11px] text-card-beige-muted-foreground">
                Sem documento o extrato fica registrado, mas marcado como sem comprovante. Envie o arquivo na aba Documentos para vinculá-lo.
              </p>
            ) : null}
            {correcting ? (
              <Field label="Motivo da correção *">
                <Textarea name="correctionReason" required minLength={10} rows={2} placeholder="Ex: administradora reemitiu o extrato com o saldo corrigido" />
              </Field>
            ) : null}
            <Field label="Observações">
              <Textarea name="notes" rows={2} defaultValue={correcting?.notes ?? ""} />
            </Field>
          </div>

          {error ? <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground" role="alert">{error}</p> : null}

          <DialogFooter>
            <Button type="submit" disabled={loading}>{loading ? "Registrando..." : correcting ? "Registrar correção" : "Registrar extrato"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

export function ContractStatementsTab({
  contractId,
  statements,
  documents,
  canEdit,
  openOnLoad = false,
}: {
  contractId: string;
  statements: CreditLetterStatement[];
  documents: ContractDocument[];
  canEdit: boolean;
  openOnLoad?: boolean;
}) {
  const [dialog, setDialog] = useState<{ open: boolean; correcting: CreditLetterStatement | null; key: number }>({
    open: openOnLoad && canEdit,
    correcting: null,
    key: 0,
  });
  const open = (correcting: CreditLetterStatement | null) => setDialog((d) => ({ open: true, correcting, key: d.key + 1 }));

  return (
    <div className="space-y-4">
      <div className="card-premium flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-h2 font-bold text-foreground"><History className="h-5 w-5 text-accent" /> Extratos e valores</h3>
          <p className="text-xs text-card-beige-muted-foreground">
            Histórico dos valores informados pela administradora ou por outra fonte. Nada é sobrescrito; correções ficam registradas com motivo.
          </p>
        </div>
        {canEdit ? (
          <Button type="button" onClick={() => open(null)} className="gap-1.5">
            <Plus className="h-4 w-4" /> Registrar extrato
          </Button>
        ) : null}
      </div>

      {statements.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhum extrato registrado ainda. Registre o primeiro com a data de referência e a fonte dos valores.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {statements.map((s, i) => (
            <StatementCard key={s.id} statement={s} index={i} onCorrect={open} canEdit={canEdit} />
          ))}
        </ul>
      )}

      <StatementDialog
        key={dialog.key}
        open={dialog.open}
        onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
        contractId={contractId}
        documents={documents}
        correcting={dialog.correcting}
      />
    </div>
  );
}
