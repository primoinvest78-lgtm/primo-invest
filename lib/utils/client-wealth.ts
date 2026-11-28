import type { ClientProfile } from "@/lib/data/clients";

const LIQUID_KEYWORDS = ["corrente", "poupança", "poupanca", "checking", "savings", "caixa", "cash"];

/**
 * Totais da ficha do cliente (painel 360º). Fonte única: a aba Visão
 * geral e o botão Compartilhar usam este cálculo, para o texto enviado
 * mostrar exatamente os números da tela.
 */
export function computeClientWealth(client: ClientProfile) {
  const holdingsFlat = client.financial_accounts.flatMap((account) =>
    account.holdings.map((h) => ({ ...h, accountType: account.account_type })),
  );
  const investmentsTotal = holdingsFlat.reduce((s, h) => s + Number(h.valuation ?? 0), 0);
  const liquidTotal = holdingsFlat
    .filter((h) => LIQUID_KEYWORDS.some((k) => h.accountType?.toLowerCase().includes(k)))
    .reduce((s, h) => s + Number(h.valuation ?? 0), 0);
  const consortiumTotal = client.consortium_contracts
    .filter((c) => c.status === "active")
    .reduce((s, c) => s + Number(c.credit_amount ?? 0), 0);
  const liabilitiesTotal = client.liabilities
    .filter((l) => l.status === "active")
    .reduce((s, l) => s + Number(l.outstanding_amount ?? 0), 0);
  const totalWealth = investmentsTotal + consortiumTotal - liabilitiesTotal;
  const activeGoals = client.wealth_goals.filter((g) => g.status === "active").length;

  return { holdingsFlat, investmentsTotal, liquidTotal, consortiumTotal, liabilitiesTotal, totalWealth, activeGoals };
}
