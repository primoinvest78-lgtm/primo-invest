import { ReminderSettingsView } from "@/components/notifications/reminder-settings-view";
import { BackLink } from "@/components/ui/back-link";
import { can, PERMISSION } from "@/lib/auth/permissions";
import { getReminderSettings } from "@/lib/data/reminders";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function LembretesPage() {
  const { organizationId, permissions } = await requireActiveMembership();
  const settings = await getReminderSettings(organizationId);
  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-white/10 p-5 shadow-panel-3d block-navy-3d md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Notificações</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Lembretes automáticos</h1>
          <p className="mt-2 max-w-3xl text-body text-secondary-foreground/75">
            Todo dia, na primeira vez que cada pessoa abre o sistema, ela recebe no sino os lembretes do que é dela — e, nos tipos marcados,
            tarefas. Escolha quais lembretes valem e com quantos dias de antecedência.
          </p>
        </div>
        <BackLink href="/notificacoes" label="Voltar às notificações" />
      </section>
      <ReminderSettingsView settings={settings} canEdit={can(permissions, PERMISSION.organizationWrite)} />
    </div>
  );
}
