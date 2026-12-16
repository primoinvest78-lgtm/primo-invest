"use server";

import { revalidatePath } from "next/cache";

import { can, PERMISSION } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { expectRows, unexpectedFailure } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";
import { REMINDER_KINDS, REMINDER_LABEL, type ReminderKind } from "@/lib/utils/reminders";

/** Configuração dos lembretes automáticos (Etapa 6a) — quem edita: "Editar dados da instituição". */
export async function saveReminderSetting(input: {
  kind: ReminderKind;
  enabled: boolean;
  daysBefore: number;
  createTask: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { organizationId, permissions } = await requireActiveMembership();
    if (!can(permissions, PERMISSION.organizationWrite)) return { ok: false, error: "Seu perfil não pode alterar os lembretes." };
    if (!REMINDER_KINDS.includes(input.kind)) return { ok: false, error: "Lembrete desconhecido." };
    if (!Number.isInteger(input.daysBefore) || input.daysBefore < 0 || input.daysBefore > 365) return { ok: false, error: "Dias entre 0 e 365." };
    const supabase = await createClient();
    const { error } = await expectRows(supabase
      .from("reminder_settings")
      .update({
        enabled: input.enabled,
        days_before: input.daysBefore,
        create_task: REMINDER_LABEL[input.kind].canCreateTask ? input.createTask : false,
        updated_at: new Date().toISOString(),
      })
      .eq("organization_id", organizationId)
      .eq("kind", input.kind));
    if (error) return { ok: false, error: unexpectedFailure(error, "Não foi possível salvar.") };
    revalidatePath("/notificacoes/lembretes");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: unexpectedFailure(e, "Não foi possível salvar.") };
  }
}
