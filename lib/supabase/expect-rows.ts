import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Por que existe: no Supabase, um UPDATE/DELETE barrado pelas regras de acesso
 * (RLS) ou que mira um registro inexistente NÃO devolve erro — só afeta zero
 * linhas. Sem esta checagem, a tela diria "salvo" sem nada ter mudado.
 *
 * Uso: envolva a operação que mira UM registro específico.
 *   const { error } = await expectRows(supabase.from("x").update(p).eq("id", id));
 *   if (error) throw error;
 *
 * Não use em limpezas em lote, onde afetar zero linhas é normal.
 */
export const NOTHING_CHANGED_MESSAGE =
  "Nenhum registro foi alterado. Ele pode ter sido removido ou o seu perfil não tem permissão para esta ação.";

type ReturningBuilder = {
  select(columns: string): PromiseLike<{ data: unknown; error: PostgrestError | null }>;
};

export async function expectRows(
  builder: ReturningBuilder,
  message: string = NOTHING_CHANGED_MESSAGE,
): Promise<{ error: PostgrestError | Error | null; count: number }> {
  const { data, error } = await builder.select("id");
  if (error) return { error, count: 0 };
  const count = Array.isArray(data) ? data.length : data ? 1 : 0;
  if (count === 0) return { error: new Error(message), count };
  return { error: null, count };
}

/**
 * Gravação secundária (trilha de auditoria, tarefa automática, evento de
 * histórico) feita DEPOIS que a ação principal já foi concluída. Se falhar,
 * não desfaz nem acusa erro ao usuário — mas deixa registrado no log do
 * servidor, em vez de se perder em silêncio.
 */
export async function bestEffort(
  operation: PromiseLike<{ error: PostgrestError | null }>,
  context: string,
): Promise<boolean> {
  const { error } = await operation;
  if (error) {
    console.error(`[gravação secundária falhou] ${context}:`, error.code, error.message);
    return false;
  }
  return true;
}
