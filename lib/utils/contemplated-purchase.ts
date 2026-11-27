/**
 * Verificação da cota contemplada adquirida (especificação §5) — função pura,
 * testada em lib/supabase/__tests__/contemplated-purchase.test.ts.
 *
 * Não decide sozinha que a operação está concluída: aponta o que falta e o que
 * diverge. "Promessa comercial" (informado pelo vendedor) nunca vale como prova.
 */

export type DocumentedContemplationInput = {
  source: string;
  contemplationStatus: string;
  transferStatus: string;
  verificationStatus: string;
  updatedCredit: number | null;
  outstandingBalance: number | null;
  minutesDocumentId: string | null;
  administratorDeclarationDocumentId: string | null;
  statementDocumentId: string | null;
  transferApprovalDocumentId: string | null;
  guaranteesNotes: string | null;
};

export type StatementSnapshot = {
  referenceDate: string;
  confidence: string;
  updatedCredit: number | null;
  outstandingBalance: number | null;
  evidenceDocumentId: string | null;
} | null;

export type PurchaseAlert = {
  code:
    | "missing_minutes"
    | "missing_administrator_confirmation"
    | "seller_informed_only"
    | "statement_missing"
    | "statement_outdated"
    | "value_divergence"
    | "overdue_installments"
    | "balance_unconfirmed"
    | "transfer_pending"
    | "guarantees_unclear";
  severity: "critical" | "warning";
  message: string;
};

const STALE_DAYS = 60;
/** Diferença acima de 1% (ou R$ 1,00) entre valor informado e documentado é divergência. */
function diverges(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return false;
  return Math.abs(a - b) > Math.max(1, Math.abs(b) * 0.01);
}

function daysSince(isoDate: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

export function assessContemplatedPurchase(
  c: DocumentedContemplationInput,
  statement: StatementSnapshot,
  overdueInstallments: number,
  today: string,
): PurchaseAlert[] {
  const alerts: PurchaseAlert[] = [];

  if (!c.minutesDocumentId) {
    alerts.push({ code: "missing_minutes", severity: "critical", message: "Falta a ata da assembleia que confirmou a contemplação." });
  }
  if (!c.administratorDeclarationDocumentId) {
    alerts.push({ code: "missing_administrator_confirmation", severity: "critical", message: "Falta a declaração da administradora confirmando a contemplação." });
  }
  if (c.source === "SELLER_INFORMED" && c.contemplationStatus === "INFORMED") {
    alerts.push({
      code: "seller_informed_only",
      severity: "critical",
      message: "A contemplação foi apenas informada pelo vendedor. Informação comercial não comprova contemplação.",
    });
  }

  if (!statement) {
    alerts.push({ code: "statement_missing", severity: "warning", message: "Não há extrato da cota registrado." });
  } else {
    if (daysSince(statement.referenceDate, today) > STALE_DAYS) {
      alerts.push({ code: "statement_outdated", severity: "warning", message: `O extrato mais recente tem mais de ${STALE_DAYS} dias.` });
    }
    if (diverges(c.updatedCredit, statement.updatedCredit) || diverges(c.outstandingBalance, statement.outstandingBalance)) {
      alerts.push({
        code: "value_divergence",
        severity: "critical",
        message: "Os valores informados na contemplação divergem do extrato registrado.",
      });
    }
    if (statement.outstandingBalance === null || statement.confidence !== "CONFIRMED") {
      alerts.push({ code: "balance_unconfirmed", severity: "warning", message: "O saldo devedor ainda não está confirmado por extrato." });
    }
  }

  if (overdueInstallments > 0) {
    alerts.push({
      code: "overdue_installments",
      severity: "critical",
      message: `Existem ${overdueInstallments} ${overdueInstallments === 1 ? "parcela vencida" : "parcelas vencidas"}.`,
    });
  }
  if (c.transferStatus !== "CONFIRMED" && c.transferStatus !== "NOT_APPLICABLE") {
    alerts.push({ code: "transfer_pending", severity: "warning", message: "A transferência da cota ainda não foi confirmada pela administradora." });
  }
  if (!c.guaranteesNotes || !c.guaranteesNotes.trim()) {
    alerts.push({ code: "guarantees_unclear", severity: "warning", message: "Garantias e restrições exigidas pela administradora ainda não foram esclarecidas." });
  }

  return alerts;
}
