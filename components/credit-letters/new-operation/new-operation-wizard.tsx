"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { checkQuotaAvailability, createCreditLetterOperation } from "@/lib/actions/credit-letters";
import type { Administrator, ClientOption, TeamMember } from "@/lib/data/credit-letters";
import { reportActionError } from "@/lib/utils/action-error";
import {
  buildPayload,
  emptyNewOperationForm,
  stepsFor,
  validateStep,
  type NewOperationForm,
  type StepKey,
} from "@/lib/utils/new-operation";

import { StepAdministrator, StepClient, StepContemplation, StepLetter, StepReview, StepType } from "./steps";

const STEP_TITLE: Record<StepKey, string> = {
  client: "Cliente",
  type: "Tipo da operação",
  administrator: "Administradora",
  letter: "Carta / cota",
  contemplation: "Contemplação",
  review: "Revisão",
};

export type OpportunityOrigin = {
  id: string;
  title: string;
  clientId: string;
  estimatedValue: number | null;
  responsibleId: string | null;
  status: string;
};

/** Etapa 5a: proposta aceita que preenche a carta. */
export type ProposalOrigin = {
  id: string;
  number: string;
  clientId: string | null;
  administratorId: string | null;
  consortiumType: string | null;
  creditAmount: number;
  termMonths: number;
  installmentAmount: number;
  adjustmentIndex: string | null;
};

export function NewOperationWizard({
  clients,
  administrators,
  team,
  today,
  initialClientId,
  fromOpportunity = null,
  fromProposal = null,
}: {
  clients: ClientOption[];
  administrators: Administrator[];
  team: TeamMember[];
  today: string;
  initialClientId: string | null;
  /** Etapa 3c: a operação nasce desta oportunidade (cliente, valor e responsável já preenchidos). */
  fromOpportunity?: OpportunityOrigin | null;
  fromProposal?: ProposalOrigin | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState<NewOperationForm>(() => {
    const base = { ...emptyNewOperationForm(today), clientId: initialClientId ?? "" };
    // Etapa 5a: a proposta aceita traz crédito, prazo, parcela, administradora e tipo.
    const withProposal = fromProposal
      ? {
          ...base,
          clientId: fromProposal.clientId ?? base.clientId,
          originProposalId: fromProposal.id,
          operationType: "NEW_ADHESION" as const,
          administratorId: fromProposal.administratorId ?? "",
          consortiumType: fromProposal.consortiumType ?? "",
          creditAmount: String(fromProposal.creditAmount),
          totalInstallments: String(fromProposal.termMonths),
          installmentAmount: String(fromProposal.installmentAmount),
          adjustmentIndex: fromProposal.adjustmentIndex ?? "",
        }
      : base;
    if (!fromOpportunity) return withProposal;
    return {
      ...withProposal,
      clientId: fromOpportunity.clientId,
      originOpportunityId: fromOpportunity.id,
      creditAmount: fromProposal ? withProposal.creditAmount : fromOpportunity.estimatedValue ? String(fromOpportunity.estimatedValue) : "",
      responsibleId: fromOpportunity.responsibleId ?? "",
      originChannel: "DIRECT",
      originDetails: fromProposal ? `Oportunidade: ${fromOpportunity.title} · proposta ${fromProposal.number}` : `Oportunidade: ${fromOpportunity.title}`,
    };
  });
  const [index, setIndex] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  // Resultado da conferência de duplicidade, guardado junto da cota conferida.
  const [quotaResult, setQuotaResult] = useState<{ key: string; existing: { id: string; clientName: string | null } | null }>({
    key: "",
    existing: null,
  });

  const steps = stepsFor(form);
  const step = steps[Math.min(index, steps.length - 1)];
  const set = <K extends keyof NewOperationForm>(key: K, value: NewOperationForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors([]);
  };

  // Confere a duplicidade da cota assim que administradora + grupo + cota estão preenchidos.
  const quotaKey =
    form.administratorId && form.groupNumber.trim() && form.quotaNumber.trim()
      ? `${form.administratorId}|${form.groupNumber.trim()}|${form.quotaNumber.trim()}`
      : "";
  const quotaCheck = {
    checking: quotaKey !== "" && quotaResult.key !== quotaKey,
    existing: quotaKey !== "" && quotaResult.key === quotaKey ? quotaResult.existing : null,
  };
  useEffect(() => {
    if (!quotaKey) return;
    let cancelled = false;
    const [administratorId, groupNumber, quotaNumber] = quotaKey.split("|");
    const timer = window.setTimeout(() => {
      checkQuotaAvailability(administratorId, groupNumber, quotaNumber)
        .then((r) => !cancelled && setQuotaResult({ key: quotaKey, existing: r.available ? null : r.existing ?? null }))
        .catch(() => !cancelled && setQuotaResult({ key: quotaKey, existing: null }));
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [quotaKey]);

  function next() {
    const problems = validateStep(step, form, today);
    if (step === "letter" && quotaCheck.existing) problems.push("Esta cota já pertence a outra carta vigente.");
    if (problems.length) {
      setErrors(problems);
      return;
    }
    setErrors([]);
    setIndex((i) => Math.min(i + 1, steps.length - 1));
  }

  async function submit() {
    for (const s of steps) {
      const problems = validateStep(s, form, today);
      if (problems.length) {
        setIndex(steps.indexOf(s));
        setErrors(problems);
        return;
      }
    }
    setSaving(true);
    try {
      const result = await createCreditLetterOperation(buildPayload(form));
      if (!result.ok) {
        setErrors([result.error]);
        return;
      }
      router.push(`/cartas-de-credito/carteira/${result.id}`);
    } catch (e) {
      reportActionError(e, "Não foi possível cadastrar a operação. Nada foi gravado — tente de novo.");
    } finally {
      setSaving(false);
    }
  }

  const props = { form, set, today };

  return (
    <div className="space-y-5">
      {fromOpportunity ? (
        <div className="rounded-2xl border-2 border-primary/40 bg-primary/10 px-4 py-3 text-body-sm text-foreground">
          Criando a partir da oportunidade <strong>{fromOpportunity.title}</strong>
          {fromOpportunity.status === "open" ? " — ao concluir, ela será marcada como ganha." : "."} Cliente, valor e
          responsável já vieram preenchidos; confira e complete os dados da carta.
        </div>
      ) : null}
      {fromProposal ? (
        <div className="rounded-2xl border-2 border-primary/40 bg-primary/10 px-4 py-3 text-body-sm text-foreground">
          Usando a proposta aceita <strong>{fromProposal.number}</strong>: crédito, prazo, parcela estimada, administradora e tipo já vieram
          preenchidos. Confira com o contrato da administradora — os números dela prevalecem. Ao concluir, a proposta fica ligada à operação.
        </div>
      ) : null}
      {/* Todas as etapas são clicáveis: dá para ir e voltar livremente. A conferência
          final ("Confirmar e cadastrar") valida todas e leva à primeira incompleta. */}
      <div className="space-y-1.5">
        <ol className="flex flex-wrap gap-2" aria-label="Etapas">
          {steps.map((s, i) => {
            const done = s !== "review" && validateStep(s, form, today).length === 0;
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => {
                    setErrors([]);
                    setIndex(i);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
                    i === index
                      ? "border-primary bg-primary text-primary-foreground shadow-md shadow-primary/30"
                      : done
                        ? "border-primary/50 bg-primary/10 text-foreground hover:bg-primary/20"
                        : "border-black/15 bg-card text-foreground hover:border-primary/60 hover:bg-primary/5"
                  }`}
                  aria-current={i === index ? "step" : undefined}
                  title={`Ir para: ${STEP_TITLE[s]}`}
                >
                  {done && i !== index ? <Check className="h-3.5 w-3.5" /> : <span className="tabular-nums">{i + 1}</span>}
                  {STEP_TITLE[s]}
                </button>
              </li>
            );
          })}
        </ol>
        <p className="text-[11px] text-card-beige-muted-foreground">Clique em qualquer etapa para ir direto a ela. ✓ = etapa completa.</p>
      </div>

      <div className="card-premium rounded-2xl p-5 md:p-6">
        <h2 className="mb-4 text-h2 font-bold text-foreground">{STEP_TITLE[step]}</h2>
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2 }}
          >
            {step === "client" ? <StepClient {...props} clients={clients} /> : null}
            {step === "type" ? <StepType {...props} team={team} /> : null}
            {step === "administrator" ? <StepAdministrator {...props} administrators={administrators} /> : null}
            {step === "letter" ? <StepLetter {...props} quotaCheck={quotaCheck} /> : null}
            {step === "contemplation" ? <StepContemplation {...props} /> : null}
            {step === "review" ? <StepReview {...props} clients={clients} administrators={administrators} team={team} /> : null}
          </motion.div>
        </AnimatePresence>

        {errors.length ? (
          <ul className="mt-4 space-y-1 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground" role="alert">
            {errors.map((e) => <li key={e}>• {e}</li>)}
          </ul>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">
          <Button type="button" variant="ghost" onClick={() => { setErrors([]); setIndex((i) => Math.max(i - 1, 0)); }} disabled={index === 0 || saving} className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Button>
          {step === "review" ? (
            <Button type="button" onClick={submit} disabled={saving} className="gap-1.5">
              <Check className="h-4 w-4" /> {saving ? "Cadastrando..." : "Confirmar e cadastrar"}
            </Button>
          ) : (
            <Button type="button" onClick={next} className="gap-1.5">
              Continuar <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
