"use server";

import { generateText, Output } from "ai";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { getFinancialSnapshot } from "@/lib/data/finance-snapshot";
import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";
import { NATURE_LABEL, type FinanceNature } from "@/lib/utils/finance";

/**
 * IA contadora operacional (Etapa B). Regra de ouro: a IA só SUGERE e
 * EXPLICA; nada é gravado sem uma pessoa clicar em "Aplicar". Ela lê o
 * retrato financeiro (A2), que já traz a origem de cada número, e nunca vê
 * dados de clientes além do nome do pagador nos lançamentos.
 *
 * Modelo pela Vercel AI Gateway (autenticação OIDC do próprio projeto na
 * Vercel). Trocar o modelo: variável AI_CONTADORA_MODEL.
 */
const MODEL = process.env.AI_CONTADORA_MODEL || "anthropic/claude-sonnet-5.5";

const SYSTEM = `Você é a contadora operacional da Primo Invest, uma instituição brasileira de consórcios e cartas de crédito.
Analisa SOMENTE o dinheiro da própria Primo Invest (nunca o dinheiro dos clientes).
Regras:
- Responda sempre em português do Brasil, simples e direto, sem palavras em inglês.
- Use apenas os números do retrato financeiro recebido; nunca invente valores. Se faltar dado, diga que falta.
- Valores em reais no formato R$ 1.234,56. Datas dd/mm/aaaa.
- Você dá orientação operacional e de organização financeira (caixa, custos, vencimentos, orçamento). Não dá recomendação de investimento nem parecer fiscal ou jurídico; quando o assunto for imposto ou lei, recomende confirmar com o contador responsável.
- Lançamentos marcados como exemplo são dados de teste: mencione isso quando eles pesarem no resultado.
- Seja breve: frases curtas, sem rodeios.`;

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function readerGuard() {
  const m = await requireActiveMembership();
  if (!can(m.permissions, PERMISSION.financeRead)) throw new Error("Seu perfil não pode ver a Gestão Financeira.");
  return m;
}

function aiError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  console.error("[ia-contadora]", msg);
  if (/auth|unauthorized|401|403|oidc|api key/i.test(msg)) return "A IA ainda não está ativada na Vercel (AI Gateway). Peça ao administrador para ativar.";
  if (/credit|balance|budget|402|insufficient/i.test(msg)) return "A conta da Vercel está sem créditos de IA. O administrador precisa ativar ou recarregar os créditos em Vercel → AI Gateway.";
  if (/rate|429/i.test(msg)) return "Muitas perguntas seguidas. Aguarde um minuto e tente de novo.";
  return "A IA não respondeu agora. Tente de novo em instantes.";
}

// ── 1. Parecer do período ────────────────────────────────────────────
const parecerSchema = z.object({
  resumo: z.string().describe("3 a 5 frases: como foi o período para o caixa da Primo Invest"),
  destaques: z.array(z.string()).describe("até 5 fatos importantes, cada um com o número"),
  alertas: z.array(z.string()).describe("até 5 riscos ou problemas: vencidos, estouro de orçamento, caixa projetado baixo, despesas sem tipo etc."),
  recomendacoes: z.array(z.string()).describe("até 5 ações práticas para a equipe financeira"),
});
export type Parecer = z.infer<typeof parecerSchema>;

export async function gerarParecer(input: { de?: string; ate?: string }): Promise<Result<Parecer>> {
  try {
    const { organizationId } = await readerGuard();
    const snapshot = await getFinancialSnapshot(organizationId, input.de, input.ate);
    const { output } = await generateText({
      model: MODEL,
      system: SYSTEM,
      output: Output.object({ schema: parecerSchema }),
      prompt: `Faça o parecer do período ${snapshot.periodo.de} a ${snapshot.periodo.ate}. Hoje é ${snapshot.hoje}.\n\nRetrato financeiro (JSON):\n${JSON.stringify(snapshot)}`,
    });
    return { ok: true, data: output };
  } catch (e) {
    return { ok: false, error: aiError(e) };
  }
}

// ── 2. Pergunte à contadora ──────────────────────────────────────────
export async function perguntarContadora(input: { pergunta: string }): Promise<Result<string>> {
  const pergunta = input.pergunta.trim().slice(0, 600);
  if (pergunta.length < 5) return { ok: false, error: "Escreva a pergunta." };
  try {
    const { organizationId } = await readerGuard();
    const snapshot = await getFinancialSnapshot(organizationId);
    const { text } = await generateText({
      model: MODEL,
      system: SYSTEM,
      prompt: `Retrato financeiro dos últimos 12 meses (JSON):\n${JSON.stringify(snapshot)}\n\nPergunta da equipe: ${pergunta}\n\nResponda em até 8 frases.`,
    });
    return { ok: true, data: text.trim() };
  } catch (e) {
    return { ok: false, error: aiError(e) };
  }
}

// ── 3. Sugestões de classificação ────────────────────────────────────
export type Sugestao = {
  entryId: string;
  descricao: string;
  valor: number;
  vencimento: string;
  tipoAtual: string | null;
  areaAtual: string | null;
  tipo: FinanceNature | null;
  tipoLabel: string | null;
  areaId: string | null;
  areaNome: string | null;
  motivo: string;
};

const sugestaoSchema = z.object({
  sugestoes: z.array(
    z.object({
      id: z.string(),
      tipo: z.enum(["fixed", "variable", "extraordinary", "asset"]).nullable().describe("null se já está certo ou não dá para saber"),
      area: z.string().nullable().describe("id exato de uma das áreas da lista, ou null"),
      motivo: z.string().describe("uma frase curta explicando"),
    }),
  ),
});

export async function sugerirClassificacoes(): Promise<Result<Sugestao[]>> {
  try {
    const { organizationId } = await readerGuard();
    const data = await getFinanceData(organizationId);
    const areas = data.costCenters.filter((c) => c.isActive);
    const catName = new Map(data.categories.map((c) => [c.id, c.name]));
    // Despesas não canceladas sem tipo ou sem área (as mais recentes primeiro, até 40).
    const pend = data.entries
      .filter((e) => e.kind === "expense" && e.status !== "cancelled" && (!e.nature || e.allocations.length === 0))
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
      .slice(0, 40);
    if (pend.length === 0) return { ok: true, data: [] };
    const { output } = await generateText({
      model: MODEL,
      system: SYSTEM,
      output: Output.object({ schema: sugestaoSchema }),
      prompt: `Classifique as despesas abaixo. Para cada uma sugira o TIPO (fixed = custo fixo, existe todo mês; variable = custo variável, acompanha o movimento; extraordinary = fora do comum; asset = compra de bens) quando estiver vazio, e a ÁREA (centro de custo) quando estiver vazia. Use só ids da lista de áreas.

Áreas disponíveis: ${JSON.stringify(areas.map((a) => ({ id: a.id, nome: a.name })))}

Despesas: ${JSON.stringify(
        pend.map((e) => ({
          id: e.id,
          descricao: e.description,
          categoria: catName.get(e.categoryId) ?? null,
          fornecedor: e.counterparty,
          valor: e.amount,
          tipoAtual: e.nature,
          temArea: e.allocations.length > 0,
        })),
      )}`,
    });
    const byId = new Map(pend.map((e) => [e.id, e]));
    const areaById = new Map(areas.map((a) => [a.id, a.name]));
    const out: Sugestao[] = [];
    for (const s of output.sugestoes) {
      const e = byId.get(s.id);
      if (!e) continue; // id inventado: ignora
      const tipo = !e.nature && s.tipo ? s.tipo : null;
      const areaId = e.allocations.length === 0 && s.area && areaById.has(s.area) ? s.area : null;
      if (!tipo && !areaId) continue;
      out.push({
        entryId: e.id,
        descricao: e.description,
        valor: e.amount,
        vencimento: e.dueDate,
        tipoAtual: e.nature ? NATURE_LABEL[e.nature] : null,
        areaAtual: e.allocations.length ? e.allocations.map((a) => areaById.get(a.costCenterId) ?? "?").join(", ") : null,
        tipo,
        tipoLabel: tipo ? NATURE_LABEL[tipo] : null,
        areaId,
        areaNome: areaId ? areaById.get(areaId) ?? null : null,
        motivo: s.motivo,
      });
    }
    return { ok: true, data: out };
  } catch (e) {
    return { ok: false, error: aiError(e) };
  }
}

/** Uma pessoa confirma a sugestão: grava o tipo e/ou a área (100%). */
export async function aplicarSugestao(input: { entryId: string; tipo: FinanceNature | null; areaId: string | null }): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const m = await requireActiveMembership();
    if (!can(m.permissions, PERMISSION.financeWrite)) return { ok: false, error: "Seu perfil não pode alterar lançamentos." };
    const supabase = await createClient();
    if (input.tipo) {
      const { error } = await supabase
        .from("finance_entries")
        .update({ nature: input.tipo })
        .eq("id", input.entryId)
        .eq("organization_id", m.organizationId)
        .is("nature", null);
      if (error) return { ok: false, error: error.code === "P0001" ? error.message : "Não foi possível gravar o tipo." };
    }
    if (input.areaId) {
      const { error } = await supabase.rpc("finance_set_allocations", {
        p_entry_id: input.entryId,
        p_items: [{ cost_center_id: input.areaId, share: 100 }],
      });
      if (error) return { ok: false, error: error.code === "P0001" ? error.message : "Não foi possível gravar a área." };
    }
    revalidatePath("/financeiro", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Não foi possível aplicar." };
  }
}
