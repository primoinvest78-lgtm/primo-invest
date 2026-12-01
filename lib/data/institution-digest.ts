import { can, PERMISSION, type PermissionList } from "@/lib/auth/permissions";
import { getFinanceAccounts, getFinanceCategories, getFinanceCostCenters, getFinanceLedger } from "@/lib/data/finance";
import { insertNotificationsOnce } from "@/lib/data/notifications";
import { createClient } from "@/lib/supabase/server";
import { bestEffort } from "@/lib/supabase/expect-rows";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { formatCurrencyBRL } from "@/lib/utils/format";
import { areaBudgetStatus, budgetStatus, matchesSituation, monthKey, projection, remaining, type BudgetRow, type FinanceEntry } from "@/lib/utils/finance";

/**
 * Avisos gerais da Primo Invest no sino (uma vez por dia por pessoa, junto
 * com os lembretes). Cada pessoa recebe só o que pode ver:
 * - quem vê a Gestão Financeira: contas vencidas, vencendo hoje,
 *   recebimentos atrasados, caixa previsto negativo e comissões a aprovar;
 * - Administrador e Gestor: clientes e leads novos desde ontem e documentos
 *   enviados pelos clientes esperando revisão.
 * A chave de cada aviso leva a data, então nada se repete no mesmo dia.
 * Falha aqui nunca derruba a navegação.
 */

type Draft = { key: string; title: string; message: string; href: string; severity: "info" | "aviso" | "critico"; module: string };

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many.replace("{n}", String(n));
}

/** Monta os avisos financeiros a partir dos mesmos cálculos das telas (testados). */
export function financeDrafts(input: {
  entries: FinanceEntry[];
  today: string;
  projectedMin: { balance: number; label: string } | null;
  pendingCommissions: { count: number; total: number };
  budgets?: BudgetRow[];
  /** Despesas extraordinárias cadastradas desde ontem. */
  newExtraordinary?: { count: number; total: number };
}): Draft[] {
  const { entries, today } = input;
  const out: Draft[] = [];
  const pick = (kind: "income" | "expense", s: "overdue" | "today") => entries.filter((e) => e.kind === kind && matchesSituation(e, s, today));
  const sum = (list: FinanceEntry[]) => list.reduce((acc, e) => acc + remaining(e), 0);

  const payOverdue = pick("expense", "overdue");
  if (payOverdue.length) {
    out.push({
      key: "pagar-vencidas",
      title: plural(payOverdue.length, "1 conta a pagar vencida", "{n} contas a pagar vencidas"),
      message: `${formatCurrencyBRL(sum(payOverdue))} da Primo Invest com vencimento passado.`,
      href: "/financeiro/contas-a-pagar?situacao=overdue",
      severity: "critico",
      module: "Gestão Financeira",
    });
  }
  const payToday = pick("expense", "today");
  if (payToday.length) {
    out.push({
      key: "pagar-hoje",
      title: plural(payToday.length, "1 conta vence hoje", "{n} contas vencem hoje"),
      message: `${formatCurrencyBRL(sum(payToday))} a pagar hoje.`,
      href: "/financeiro/contas-a-pagar?situacao=today",
      severity: "aviso",
      module: "Gestão Financeira",
    });
  }
  const recOverdue = pick("income", "overdue");
  if (recOverdue.length) {
    out.push({
      key: "receber-atrasado",
      title: plural(recOverdue.length, "1 recebimento atrasado", "{n} recebimentos atrasados"),
      message: `${formatCurrencyBRL(sum(recOverdue))} a receber com vencimento passado.`,
      href: "/financeiro/contas-a-receber?situacao=overdue",
      severity: "aviso",
      module: "Gestão Financeira",
    });
  }
  if (input.projectedMin && input.projectedMin.balance < 0) {
    out.push({
      key: "caixa-negativo",
      title: "O caixa previsto fica negativo",
      message: `Pelas contas em aberto, o saldo chega a ${formatCurrencyBRL(input.projectedMin.balance)} na semana de ${input.projectedMin.label}. É uma previsão.`,
      href: "/financeiro/fluxo-de-caixa",
      severity: "critico",
      module: "Gestão Financeira",
    });
  }
  if (input.pendingCommissions.count) {
    out.push({
      key: "comissoes",
      title: plural(input.pendingCommissions.count, "1 comissão a aprovar", "{n} comissões a aprovar"),
      message: `${formatCurrencyBRL(input.pendingCommissions.total)} calculados esperando aprovação.`,
      href: "/financeiro/comissoes",
      severity: "info",
      module: "Gestão Financeira",
    });
  }
  for (const b of input.budgets ?? []) {
    if (b.status === "ok") continue;
    out.push({
      key: `orcamento-${b.status}-${b.categoryId}`,
      title: b.status === "estourou" ? `Orçamento estourado: ${b.name}` : `Orçamento em ${Math.floor(b.usedPct)}%: ${b.name}`,
      message: `Pago no mês ${formatCurrencyBRL(b.spent)} de ${formatCurrencyBRL(b.budget)} orçados.`,
      href: "/financeiro",
      severity: b.status === "estourou" ? "critico" : "aviso",
      module: "Gestão Financeira",
    });
  }
  if (input.newExtraordinary?.count) {
    out.push({
      key: "extraordinaria",
      title: plural(input.newExtraordinary.count, "1 despesa extraordinária registrada", "{n} despesas extraordinárias registradas"),
      message: `${formatCurrencyBRL(input.newExtraordinary.total)} lançados como extraordinários desde ontem.`,
      href: "/financeiro/despesas?natureza=extraordinary&situacao=all",
      severity: "aviso",
      module: "Gestão Financeira",
    });
  }
  return out;
}

export async function syncInstitutionDigest(organizationId: string, userId: string, role: string, permissions: PermissionList): Promise<void> {
  const supabase = await createClient();
  const today = todayInBrasilia();
  const drafts: Draft[] = [];

  if (can(permissions, PERMISSION.financeRead)) {
    const [accounts, ledger, comm, categories, centers] = await Promise.all([
      getFinanceAccounts(organizationId),
      getFinanceLedger(organizationId),
      supabase.from("commissions").select("amount").eq("organization_id", organizationId).eq("status", "pending"),
      getFinanceCategories(organizationId),
      getFinanceCostCenters(organizationId),
    ]);
    const monthStart = `${monthKey(today)}-01`;
    const budgets = [
      ...budgetStatus({ categories, movements: ledger.movements, from: monthStart, to: today, today }),
      ...areaBudgetStatus({ costCenters: centers, entries: ledger.entries, movements: ledger.movements, from: monthStart, to: today, today }).map((b) => ({
        ...b,
        categoryId: `area-${b.categoryId}`,
        name: `área ${b.name}`,
      })),
    ];
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const extra = ledger.entries.filter((e) => e.kind === "expense" && e.nature === "extraordinary" && e.status !== "cancelled" && e.createdAt >= since);
    const proj = projection(accounts, ledger.entries, ledger.movements, today, 4).slice(1);
    const min = proj.reduce<{ balance: number; label: string } | null>((m, p) => (!m || p.balance < m.balance ? p : m), null);
    const pend = ((comm.data ?? []) as { amount: number | string }[]).map((c) => Number(c.amount));
    drafts.push(
      ...financeDrafts({
        entries: ledger.entries,
        today,
        projectedMin: accounts.length ? min : null,
        pendingCommissions: { count: pend.length, total: pend.reduce((a, b) => a + b, 0) },
        budgets,
        newExtraordinary: { count: extra.length, total: extra.reduce((a, e) => a + e.amount, 0) },
      }),
    );
  }

  if (role === "admin" || role === "manager") {
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const [clients, leads, uploads] = await Promise.all([
      supabase.from("clients").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).gte("created_at", since),
      supabase.from("leads").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).gte("created_at", since),
      supabase.from("client_document_submissions").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("status", "pending"),
    ]);
    const nClients = clients.count ?? 0;
    const nLeads = leads.count ?? 0;
    const nUploads = uploads.count ?? 0;
    if (nClients) {
      drafts.push({
        key: "clientes-novos",
        title: plural(nClients, "1 cliente novo desde ontem", "{n} clientes novos desde ontem"),
        message: "Cadastros feitos nas últimas 24 horas.",
        href: "/clientes",
        severity: "info",
        module: "Clientes",
      });
    }
    if (nLeads) {
      drafts.push({
        key: "leads-novos",
        title: plural(nLeads, "1 lead novo desde ontem", "{n} leads novos desde ontem"),
        message: "Contatos que chegaram nas últimas 24 horas.",
        href: "/leads",
        severity: "info",
        module: "Leads",
      });
    }
    if (nUploads) {
      drafts.push({
        key: "documentos-clientes",
        title: plural(nUploads, "1 documento de cliente para revisar", "{n} documentos de clientes para revisar"),
        message: "Enviados pela Área do Cliente e ainda sem revisão.",
        href: "/cartas-de-credito/area-do-cliente",
        severity: "aviso",
        module: "Área do Cliente",
      });
    }
  }

  if (!drafts.length) return;
  await insertNotificationsOnce(
    drafts.map((d) => ({
        organization_id: organizationId,
        user_id: userId,
        title: d.title,
        message: d.message,
        notification_type: `primo_${d.key}`,
        href: d.href,
        severity: d.severity,
        source_module: d.module,
        dedupe_key: `primo:${d.key}:${today}`,
      })),
    "avisos gerais da Primo Invest",
  );
}

/** Sino cheio: guarda as 100 mais recentes e apaga as LIDAS mais antigas que passarem disso. */
export async function pruneNotifications(userId: string, keep = 100): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id")
    .eq("user_id", userId)
    .not("read_at", "is", null)
    .order("created_at", { ascending: false })
    .range(keep, keep + 999);
  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
  if (!ids.length) return;
  await bestEffort(supabase.from("notifications").delete().eq("user_id", userId).in("id", ids), "limpeza do sino cheio");
}
