import type { ClientProfile } from "@/lib/data/clients";
import { maskDocument, type ShareContent, type ShareRecipient, type ShareSection } from "@/lib/share/engine";
import { computeClientWealth } from "@/lib/utils/client-wealth";
import { CONTRACT_STATUS_LABEL } from "@/lib/utils/consortium-helpers";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

const CLIENT_STATUS_LABEL: Record<string, string> = {
  active: "Ativo",
  inactive: "Inativo",
  prospect: "Prospect",
};

const LIABILITY_STATUS_LABEL: Record<string, string> = {
  active: "Ativo",
  paid: "Quitado",
  settled: "Quitado",
  closed: "Encerrado",
};

const GOAL_STATUS_LABEL: Record<string, string> = {
  active: "Ativa",
  completed: "Concluída",
  paused: "Pausada",
  cancelled: "Cancelada",
};

function pct(current: number, target: number): string {
  if (target <= 0) return "—";
  return `${Math.min((current / target) * 100, 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`;
}

/**
 * Conteúdo de compartilhamento da ficha do cliente.
 *
 * O que NUNCA sai: notas internas, tarefas, interações, documentos
 * anexados, e-mail/telefone/endereço (o destinatário pode ser um
 * terceiro). CPF/CNPJ sai mascarado.
 */
export function buildClientShareContent(client: ClientProfile): ShareContent {
  const w = computeClientWealth(client);
  const currentRisk = [...client.client_risk_profiles].sort((a, b) => (a.valid_from < b.valid_from ? 1 : -1))[0];

  const highlights = [
    { label: "Patrimônio total", value: formatCurrencyBRL(w.totalWealth) },
    { label: "Investimentos", value: formatCurrencyBRL(w.investmentsTotal) },
    { label: "Liquidez", value: formatCurrencyBRL(w.liquidTotal) },
    { label: "Consórcios ativos (crédito)", value: formatCurrencyBRL(w.consortiumTotal) },
    { label: "Passivos ativos", value: formatCurrencyBRL(w.liabilitiesTotal) },
    { label: "Metas ativas", value: String(w.activeGoals) },
  ];

  const sections: ShareSection[] = [
    {
      title: "Dados do cliente",
      lines: [
        { label: "Nome", value: client.full_name },
        { label: "Documento", value: maskDocument(client.document_number) },
        { label: "Situação", value: CLIENT_STATUS_LABEL[client.status] ?? client.status },
        { label: "Assessor responsável", value: client.assigned_advisor?.full_name ?? "Não vinculado" },
        ...(currentRisk
          ? [{ label: "Perfil de investidor", value: `${currentRisk.risk_tolerance} (desde ${formatDate(currentRisk.valid_from)})` }]
          : []),
      ],
    },
    {
      title: "Contas e investimentos",
      table: {
        columns: ["Conta", "Instituição", "Saldo"],
        rows: client.financial_accounts.map((a) => [
          a.account_name ?? "Conta",
          a.institution_name ?? "—",
          formatCurrencyBRL(a.holdings.reduce((s, h) => s + Number(h.valuation ?? 0), 0)),
        ]),
      },
    },
    {
      title: "Consórcios",
      table: {
        columns: ["Administradora", "Crédito", "Parcelas", "Situação"],
        rows: client.consortium_contracts.map((c) => [
          c.administrator_name ?? "Consórcio",
          formatCurrencyBRL(c.credit_amount),
          c.total_installments ? `${c.paid_installments}/${c.total_installments}` : String(c.paid_installments),
          CONTRACT_STATUS_LABEL[c.status] ?? c.status,
        ]),
      },
    },
    {
      title: "Passivos",
      table: {
        columns: ["Passivo", "Saldo devedor", "Parcela", "Situação"],
        rows: client.liabilities.map((l) => [
          l.name,
          formatCurrencyBRL(l.outstanding_amount),
          formatCurrencyBRL(l.monthly_payment),
          LIABILITY_STATUS_LABEL[l.status] ?? l.status,
        ]),
      },
    },
    {
      title: "Metas",
      table: {
        columns: ["Meta", "Objetivo", "Acumulado", "Progresso", "Situação"],
        rows: client.wealth_goals.map((g) => [
          g.name,
          formatCurrencyBRL(g.target_amount),
          formatCurrencyBRL(g.current_amount),
          pct(Number(g.current_amount ?? 0), Number(g.target_amount ?? 0)),
          GOAL_STATUS_LABEL[g.status] ?? g.status,
        ]),
      },
    },
  ];

  return {
    module: "clientes",
    recordType: "cliente",
    recordId: client.id,
    recordLabel: client.full_name,
    title: `${client.full_name} — posição patrimonial`,
    subtitle: client.assigned_advisor?.full_name ? `Assessor responsável: ${client.assigned_advisor.full_name}` : null,
    highlights,
    sections,
    generatedAt: new Date().toISOString(),
    path: `/clientes/${client.id}`,
  };
}

/** O próprio cliente como destinatário sugerido (telefone e e-mail preenchidos). */
export function clientAsRecipient(client: Pick<ClientProfile, "id" | "full_name" | "phone" | "email">): ShareRecipient {
  return { kind: "cliente", clientId: client.id, name: client.full_name, phone: client.phone, email: client.email };
}
