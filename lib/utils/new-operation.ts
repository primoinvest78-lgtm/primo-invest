/**
 * Nova Operação — estado do assistente, validação por etapa e montagem dos dados
 * enviados ao servidor. Funções puras (testadas em
 * lib/supabase/__tests__/new-operation.test.ts).
 */
import { parseNumberBR } from "./parse-number-br.ts";

export type OperationType = "NEW_ADHESION" | "CONTEMPLATED_PURCHASE";

export type NewOperationForm = {
  clientId: string;
  /** Etapa 3c: oportunidade que originou a operação ("" = nenhuma). */
  originOpportunityId: string;
  /** Etapa 5a: proposta aceita que originou a operação ("" = nenhuma). */
  originProposalId: string;
  operationType: OperationType | "";
  originChannel: string;
  originDetails: string;
  primoRole: string;
  primoRoleDetails: string;
  responsibleId: string;
  administratorId: string;
  contractNumber: string;
  consortiumType: string;
  category: string;
  assetDescription: string;
  regulationReference: string;
  informationSource: string;
  informationCheckedAt: string;
  groupNumber: string;
  quotaNumber: string;
  quotaIdentifier: string;
  creditAmount: string;
  installmentAmount: string;
  totalInstallments: string;
  paidInstallments: string;
  startDate: string;
  installmentDueDay: string;
  adjustmentIndex: string;
  notes: string;
  stReferenceDate: string;
  stSource: string;
  stConfidence: string;
  stUpdatedCredit: string;
  stOutstandingBalance: string;
  stTotalPaid: string;
  stOverdueInstallments: string;
  stBidAmount: string;
  stEmbeddedBidAmount: string;
  stNetAvailableEstimate: string;
  ctDate: string;
  ctMethod: string;
  ctAssemblyNumber: string;
  ctAssemblyDate: string;
  ctMinutesNumber: string;
  ctCreditAtContemplation: string;
  ctUpdatedCredit: string;
  ctYieldsInformed: string;
  ctBidPaid: string;
  ctEmbeddedBid: string;
  ctOutstandingBalance: string;
  ctRemainingInstallments: string;
  ctSource: string;
  ctGuaranteesNotes: string;
  ctNotes: string;
};

export function emptyNewOperationForm(today: string): NewOperationForm {
  return {
    clientId: "", originOpportunityId: "", originProposalId: "", operationType: "", originChannel: "", originDetails: "", primoRole: "TO_CONFIRM", primoRoleDetails: "",
    responsibleId: "", administratorId: "", contractNumber: "", consortiumType: "", category: "", assetDescription: "",
    regulationReference: "", informationSource: "", informationCheckedAt: today, groupNumber: "", quotaNumber: "",
    quotaIdentifier: "", creditAmount: "", installmentAmount: "", totalInstallments: "", paidInstallments: "0",
    startDate: "", installmentDueDay: "", adjustmentIndex: "", notes: "", stReferenceDate: today,
    stSource: "ADMINISTRATOR_STATEMENT", stConfidence: "CONFIRMED", stUpdatedCredit: "", stOutstandingBalance: "",
    stTotalPaid: "", stOverdueInstallments: "", stBidAmount: "", stEmbeddedBidAmount: "", stNetAvailableEstimate: "",
    ctDate: "", ctMethod: "", ctAssemblyNumber: "", ctAssemblyDate: "", ctMinutesNumber: "", ctCreditAtContemplation: "",
    ctUpdatedCredit: "", ctYieldsInformed: "", ctBidPaid: "", ctEmbeddedBid: "", ctOutstandingBalance: "",
    ctRemainingInstallments: "", ctSource: "", ctGuaranteesNotes: "", ctNotes: "",
  };
}

export type StepKey = "client" | "type" | "administrator" | "letter" | "contemplation" | "review";

export function stepsFor(form: NewOperationForm): StepKey[] {
  return form.operationType === "CONTEMPLATED_PURCHASE"
    ? ["client", "type", "administrator", "letter", "contemplation", "review"]
    : ["client", "type", "administrator", "letter", "review"];
}

const num = (v: string) => parseNumberBR(v);
const int = (v: string) => {
  const n = parseNumberBR(v);
  return n === null ? null : Number.isInteger(n) ? n : NaN;
};
const bad = (n: number | null) => n !== null && (Number.isNaN(n) || n < 0);

/** Mensagens do que falta/está errado na etapa (vazio = pode avançar). */
export function validateStep(step: StepKey, f: NewOperationForm, today: string): string[] {
  const e: string[] = [];
  const future = (d: string, label: string) => {
    if (d && d > today) e.push(`${label} não pode ser futura.`);
  };
  switch (step) {
    case "client":
      if (!f.clientId) e.push("Selecione o cliente.");
      break;
    case "type":
      if (!f.operationType) e.push("Escolha o tipo da operação.");
      if (!f.originChannel) e.push("Informe a origem da operação.");
      break;
    case "administrator":
      if (!f.administratorId) e.push("Selecione a administradora.");
      if (!f.consortiumType) e.push("Escolha o tipo de consórcio.");
      future(f.informationCheckedAt, "A data de conferência");
      break;
    case "letter": {
      if (!f.groupNumber.trim()) e.push("Informe o grupo.");
      if (!f.quotaNumber.trim()) e.push("Informe a cota.");
      const credit = num(f.creditAmount);
      if (credit === null || bad(credit) || credit === 0) e.push("Informe o valor original do crédito.");
      const total = int(f.totalInstallments);
      const paid = int(f.paidInstallments || "0");
      if (total === null || bad(total) || total === 0) e.push("Informe a quantidade de parcelas.");
      if (bad(paid)) e.push("Parcelas pagas inválidas.");
      if (total && paid !== null && !bad(paid) && paid > total) e.push("Parcelas pagas não podem passar do total.");
      const due = int(f.installmentDueDay);
      if (due !== null && (bad(due) || due < 1 || due > 31)) e.push("Dia de vencimento deve estar entre 1 e 31.");
      for (const [v, label] of [
        [f.installmentAmount, "Valor da parcela"], [f.stUpdatedCredit, "Crédito atualizado"],
        [f.stOutstandingBalance, "Saldo devedor"], [f.stTotalPaid, "Total pago"], [f.stBidAmount, "Lance"],
        [f.stEmbeddedBidAmount, "Lance embutido"], [f.stNetAvailableEstimate, "Líquido estimado"],
        [f.stOverdueInstallments, "Parcelas vencidas"],
      ] as const) {
        if (bad(num(v))) e.push(`${label}: valor inválido.`);
      }
      const bid = num(f.stBidAmount);
      const emb = num(f.stEmbeddedBidAmount);
      if (bid !== null && emb !== null && !bad(bid) && !bad(emb) && emb > bid) e.push("O lance embutido não pode ser maior que o lance.");
      future(f.startDate, "A data de adesão");
      future(f.stReferenceDate, "A data de referência dos valores");
      break;
    }
    case "contemplation": {
      if (!f.ctDate) e.push("Informe a data da contemplação.");
      if (!f.ctMethod) e.push("Informe se foi por sorteio ou lance.");
      if (!f.ctSource) e.push("Informe a fonte da informação da contemplação.");
      future(f.ctDate, "A data da contemplação");
      future(f.ctAssemblyDate, "A data da assembleia");
      for (const [v, label] of [
        [f.ctCreditAtContemplation, "Crédito na contemplação"], [f.ctUpdatedCredit, "Crédito atualizado"],
        [f.ctYieldsInformed, "Rendimentos"], [f.ctBidPaid, "Lance pago"], [f.ctEmbeddedBid, "Lance embutido"],
        [f.ctOutstandingBalance, "Saldo devedor"], [f.ctRemainingInstallments, "Parcelas restantes"],
        [f.ctAssemblyNumber, "Número da assembleia"],
      ] as const) {
        if (bad(num(v))) e.push(`${label}: valor inválido.`);
      }
      const bp = num(f.ctBidPaid);
      const eb = num(f.ctEmbeddedBid);
      if (bp !== null && eb !== null && !bad(bp) && !bad(eb) && eb > bp) e.push("O lance embutido não pode ser maior que o lance pago.");
      break;
    }
    case "review":
      break;
  }
  return e;
}

/** Monta o envio ao servidor (os números chegam já convertidos). */
export function buildPayload(f: NewOperationForm) {
  const st = {
    referenceDate: f.stReferenceDate,
    source: f.stSource,
    confidence: f.stConfidence,
    updatedCredit: num(f.stUpdatedCredit),
    outstandingBalance: num(f.stOutstandingBalance),
    totalPaid: num(f.stTotalPaid),
    overdueInstallments: int(f.stOverdueInstallments),
    bidAmount: num(f.stBidAmount),
    embeddedBidAmount: num(f.stEmbeddedBidAmount),
    netAvailableEstimate: num(f.stNetAvailableEstimate),
  };
  const hasStatement = [st.updatedCredit, st.outstandingBalance, st.totalPaid, st.overdueInstallments, st.bidAmount,
    st.embeddedBidAmount, st.netAvailableEstimate].some((v) => v !== null);
  return {
    clientId: f.clientId,
    operationType: f.operationType as OperationType,
    originChannel: f.originChannel || null,
    originDetails: f.originDetails,
    primoRole: f.primoRole || "TO_CONFIRM",
    primoRoleDetails: f.primoRoleDetails,
    responsibleId: f.responsibleId || null,
    originOpportunityId: f.originOpportunityId || null,
    originProposalId: f.originProposalId || null,
    administratorId: f.administratorId,
    contractNumber: f.contractNumber,
    consortiumType: f.consortiumType,
    category: f.category,
    assetDescription: f.assetDescription,
    regulationReference: f.regulationReference,
    informationSource: f.informationSource,
    informationCheckedAt: f.informationCheckedAt || null,
    groupNumber: f.groupNumber,
    quotaNumber: f.quotaNumber,
    quotaIdentifier: f.quotaIdentifier,
    creditAmount: num(f.creditAmount),
    installmentAmount: num(f.installmentAmount),
    totalInstallments: int(f.totalInstallments),
    paidInstallments: int(f.paidInstallments || "0"),
    startDate: f.startDate || null,
    installmentDueDay: int(f.installmentDueDay),
    adjustmentIndex: f.adjustmentIndex,
    notes: f.notes,
    statement: hasStatement ? st : null,
    contemplation:
      f.operationType === "CONTEMPLATED_PURCHASE"
        ? {
            contemplationDate: f.ctDate,
            method: f.ctMethod,
            assemblyNumber: int(f.ctAssemblyNumber),
            assemblyDate: f.ctAssemblyDate || null,
            minutesNumber: f.ctMinutesNumber,
            creditAtContemplation: num(f.ctCreditAtContemplation),
            updatedCredit: num(f.ctUpdatedCredit),
            yieldsInformed: num(f.ctYieldsInformed),
            bidPaid: num(f.ctBidPaid),
            embeddedBid: num(f.ctEmbeddedBid),
            outstandingBalance: num(f.ctOutstandingBalance),
            remainingInstallments: int(f.ctRemainingInstallments),
            source: f.ctSource,
            guaranteesNotes: f.ctGuaranteesNotes,
            notes: f.ctNotes,
          }
        : null,
  };
}

/** Busca de cliente por nome (sem acento) ou CPF/CNPJ (só dígitos). */
export function matchClient(c: { fullName: string; document: string | null }, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  const fold = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (fold(c.fullName).includes(fold(q))) return true;
  const digits = q.replace(/\D/g, "");
  return digits.length >= 3 && (c.document ?? "").replace(/\D/g, "").includes(digits);
}
