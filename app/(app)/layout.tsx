import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AppShell } from "@/components/dashboard/app-shell";
import { ActionErrorToaster } from "@/components/ui/action-error-toaster";
import { getPortalIdentity } from "@/lib/data/client-portal";
import { getNotificationSummary, syncPersonalDigest, type AppNotification } from "@/lib/data/notifications";
import { syncReminders } from "@/lib/data/reminders";
import { NO_ACTIVE_ORGANIZATION, requireActiveMembership, type ActiveMembership } from "@/lib/supabase/session";

// Rotas autenticadas dependem de sessão/cookies por requisição e nunca devem
// ser pré-renderizadas em build: sem isso o Next tenta gerar página estática
// e falha (o erro de env ausente acontece antes de qualquer chamada a
// cookies(), então o Next não detecta a rota como dinâmica sozinho).
export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  // Garante sessão + organização ativa antes de renderizar qualquer rota
  // autenticada (o middleware já redireciona sem sessão, isso é defesa em
  // profundidade e falha cedo se o usuário não tiver organization_member).
  // Conta sem vínculo ativo (ex.: entrou pelo Google sem ter sido
  // liberada) vai para uma tela clara em vez da tela genérica de erro.
  let membership: ActiveMembership;
  try {
    membership = await requireActiveMembership();
  } catch (e) {
    if (e instanceof Error && e.message === NO_ACTIVE_ORGANIZATION) {
      // Cliente com Área do Cliente liberada não é da equipe: vai para a área dele.
      const portal = await getPortalIdentity().catch(() => null);
      redirect(portal ? "/cliente" : "/sem-acesso");
    }
    throw e;
  }
  const { fullName, email, role, userId, organizationId, permissions } = membership;

  // Notificações internas: resumo pessoal do dia + contagem real pro sino.
  // Falha aqui nunca derruba a navegação — o sino só aparece vazio.
  let notifications: { items: AppNotification[]; unread: number; total?: number } = { items: [], unread: 0, total: 0 };
  try {
    await syncPersonalDigest(organizationId, userId);
    // Etapa 6a: lembretes automáticos (uma vez por dia por pessoa).
    await syncReminders(organizationId, userId, role, permissions).catch((e) => console.error("[lembretes] falhou:", e));
    notifications = await getNotificationSummary(userId);
  } catch (error) {
    console.error("[notificações] falha ao montar o sino:", error);
    notifications = { items: [], unread: 0, total: 0 };
  }

  return (
    <>
      <AppShell user={{ fullName, email, role, userId }} notifications={notifications}>{children}</AppShell>
      <ActionErrorToaster />
    </>
  );
}
