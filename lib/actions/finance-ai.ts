"use server";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinanceData } from "@/lib/data/finance";
import { getFinancialSnapshot } from "@/lib/data/finance-snapshot";
import { createClient } from "@/lib/supabase/server";
import { expectRows, unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";
import { NATURE_LABEL, type FinanceNature } from "@/lib/utils/finance";

/**
 * IA contadora operacional (Etapa B). Regra de ouro: a IA só SUGERE e
 * EXPLICA; nada é gravado sem uma pessoa clicar em "Aplicar". Ela lê o
 * retrato financeiro (A2), que já traz a origem de cada número, e nunca vê
 * dados de clientes além do nome do pagador nos lançamentos.
 *
 * Usa a API da Anthropic direto, com a chave própria da Primo Invest
 * (variável ANTHROPIC_API_KEY na Vercel — a cobrança vai para a conta da
 * Anthropic, sem créditos da Vercel). Trocar o modelo: AI_CONTADORA_MODEL.
 * Se o modelo recusar por segurança, a própria API repete com um modelo
 * reserva (fallbacks "default").
 */
const MODEL = process.env.AI_CONTADORA_MODEL || "claude-opus-5-5";
const BETAS = ["server-side-fallback-2026-07-01"];

const SYSTEM = `Você é a contadora operacional da Primo Invest, uma instituição brasileira de consórcios e cartas de crédito.
Analisa SOMENTE o dinheiro da própria Primo Invest (nunca o dinheiro dos clientes).
Regras:
- Responda sempre em português do Brasil, simples e direto, sem palavras em inglês.
- Use apenas os números do retrato financeiro recebido; nunca invente valores. Se faltar dado, diga que falta.
- Valores em reais no formato R$ 1.234,56. Datas dd/mm/aaaa.
- Você dá orientação operacional e de organização financeira (caixa, custos, vencimentos, orçamento). Não dá recomendação de investimento nem parecer fiscal ou jurídico; quando o assunto for imposto ou lei, recomende confirmar com o contador responsável.
- Lançamentos marcados como exemplo são dados de teste: mencione isso quando eles pesarem no resultado.
- Seja breve: frases curtas, sem rodeios.`;

class IaNaoConfigurada extends Error {}
class IaRecusou extends Error {}

function anthropic() {
  if (!process.env.ANTHROPIC_API_KEY) throw new IaNaoConfigurada();
  return new Anthropic();
}

/** Resposta em formato fixo (validado pelo esquema). */
async function askStructured<S extends z.ZodType>(schema: S, prompt: string): Promise<z.infer<S>> {
  const res = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: BETAS,
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
    messages: [{ role: "user", content: prompt }],
  });
  if (res.stop_reason === "refusal" || res.parsed_output == null) throw new IaRecusou();
  return res.parsed_output as z.infer<S>;
}

/** Resposta em texto livre. */
async function askText(prompt: string): Promise<string> {
  const res = await anthropic().beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: BETAS,
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: "medium" },
    messages: [{ role: "user", content: prompt }],
  });
  if (res.stop_reason === "refusal") throw new IaRecusou();
  return res.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("")
    .trim();
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function readerGuard() {
  const m = await requireActiveMembership();
  if (!can(m.permissions, PERMISSION.financeRead)) throw new Error("Seu perfil não pode ver a Gestão Financeira.");
  return m;
}

function aiError(e: unknown): string {
  if (e instanceof IaNaoConfigurada) {
    return "A IA contadora ainda não foi ativada: falta cadastrar a chave da Anthropic (ANTHROPIC_API_KEY) na Vercel. Peça ao administrador.";
  }
  if (e instanceof IaRecusou) return "A IA não conseguiu responder a esse pedido. Tente reformular.";
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    return "A chave da Anthropic cadastrada na Vercel não foi aceita. O administrador precisa conferir a chave em console.anthropic.com.";
  }
  if (e instanceof Anthropic.RateLimitError) return "Muitas perguntas seguidas. Aguarde um minuto e tente de novo.";
  if (e instanceof Anthropic.APIError) {
    console.error("[ia-contadora]", e.status, e.message);
    if (/credit|balance|billing|spend/i.test(e.message)) {
      return "A conta da Anthropic está sem saldo ou atingiu o limite de gasto. O administrador precisa recarregar em console.anthropic.com.";
    }
    return "A IA não respondeu agora. Tente de novo em instantes.";
  }
  const msg = e instanceof Error ? e.message : String(e);
  console.error("[ia-contadora]", msg);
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
    const output = await askStructured(
      parecerSchema,
      `Faça o parecer do período ${snapshot.periodo.de} a ${snapshot.periodo.ate}. Hoje é ${snapshot.hoje}.\n\nRetrato financeiro (JSON):\n${JSON.stringify(snapshot)}`,
    );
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
    const text = await askText(
      `Retrato financeiro dos últimos 12 meses (JSON):\n${JSON.stringify(snapshot)}\n\nPergunta da equipe: ${pergunta}\n\nResponda em até 8 frases.`,
    );
    return { ok: true, data: text };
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
    const output = await askStructured(
      sugestaoSchema,
      `Classifique as despesas abaixo. Para cada uma sugira o TIPO (fixed = custo fixo, existe todo mês; variable = custo variável, acompanha o movimento; extraordinary = fora do comum; asset = compra de bens) quando estiver vazio, e a ÁREA (centro de custo) quando estiver vazia. Use só ids da lista de áreas.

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
    );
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
      const { error } = await expectRows(supabase
        .from("finance_entries")
        .update({ nature: input.tipo })
        .eq("id", input.entryId)
        .eq("organization_id", m.organizationId)
        .is("nature", null), "O tipo não foi gravado: este lançamento já tem tipo definido ou o seu perfil não tem permissão.");
      if (error) return { ok: false, error: !("code" in error) || error.code === "P0001" ? error.message : unexpectedFailure(error, "Não foi possível gravar o tipo.") };
    }
    if (input.areaId) {
      const { error } = await supabase.rpc("finance_set_allocations", {
        p_entry_id: input.entryId,
        p_items: [{ cost_center_id: input.areaId, share: 100 }],
      });
      if (error) return { ok: false, error: error.code === "P0001" ? error.message : unexpectedFailure(error, "Não foi possível gravar a área.") };
    }
    revalidatePath("/financeiro", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Não foi possível aplicar." };
  }
}
