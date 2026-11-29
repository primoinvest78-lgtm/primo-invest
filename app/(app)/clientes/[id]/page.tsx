import { notFound } from "next/navigation";

import { ClientProfileTabs } from "@/components/clients/client-profile-tabs";
import { ReportShortcutButton } from "@/components/reports/report-shortcut-button";
import { ClientQuickActions } from "@/components/clients/quick-actions";
import { ShareButton } from "@/components/shared/share-button";
import { BackLink } from "@/components/ui/back-link";
import { getClientProfile, getClientTimeline, getClientWealthHistory } from "@/lib/data/clients";
import { buildClientShareContent, clientAsRecipient } from "@/lib/share/builders/client";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function ClientProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { organizationId, fullName } = await requireActiveMembership();
  const client = await getClientProfile(organizationId, id);

  if (!client) {
    notFound();
  }

  const [wealthHistory, timeline] = await Promise.all([
    getClientWealthHistory(organizationId, id),
    getClientTimeline(id),
  ]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cliente</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">
            {client.full_name}
          </h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            {client.assigned_advisor?.full_name
              ? `Assessor responsável: ${client.assigned_advisor.full_name}`
              : "Sem assessor vinculado"}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-3">
          <BackLink href="/clientes" label="Voltar a Clientes" />
          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* Leva este cliente direto pro gerador — o assessor não
                precisa ir a /relatorios e reselecionar quem já está
                olhando. */}
            <ReportShortcutButton
              type="cliente"
              clientId={client.id}
              label="Relatório do cliente"
            />
            <ClientQuickActions clientId={client.id} />
            <ShareButton
              content={buildClientShareContent(client)}
              suggestedRecipient={clientAsRecipient(client)}
              senderName={fullName}
            />
          </div>
        </div>
      </section>

      <ClientProfileTabs client={client} organizationId={organizationId} wealthHistory={wealthHistory} timeline={timeline} />
    </div>
  );
}
