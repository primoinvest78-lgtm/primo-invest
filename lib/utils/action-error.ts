/**
 * Mensagem de erro de uma ação do servidor para mostrar na tela.
 *
 * Em produção o Next.js troca a mensagem de qualquer erro lançado numa
 * ação do servidor por um aviso genérico em inglês ("An error occurred in
 * the Server Components render…"), com um `digest` para o log. Mostrar
 * `e.message` direto exibia esse texto em inglês para o usuário.
 * Aqui: mensagem real quando ela chega (ambiente local), texto em
 * português da própria tela quando ela foi mascarada.
 */
export function actionErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const masked =
    "digest" in error ||
    /Server Components render|omitted in production|Failed to fetch|NetworkError|Load failed/i.test(error.message);
  if (masked || !error.message.trim()) return fallback;
  return error.message;
}

export const ACTION_ERROR_EVENT = "primo:action-error";

/**
 * Mostra o aviso global de falha (ActionErrorToaster). Use no `catch` de
 * botões e formulários que não têm um campo de erro próprio na tela.
 */
export function reportActionError(error: unknown, fallback: string): void {
  console.error("[ação] falhou:", error);
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<string>(ACTION_ERROR_EVENT, { detail: actionErrorMessage(error, fallback) }),
  );
}
