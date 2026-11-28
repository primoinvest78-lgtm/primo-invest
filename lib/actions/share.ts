"use server";

import { revalidatePath } from "next/cache";

import {
  SHARE_CHANNELS,
  SHARE_MODES,
  SHARE_MODULES,
  type ShareChannel,
  type ShareMode,
  type ShareModule,
} from "@/lib/share/engine";
import { bestEffort } from "@/lib/supabase/expect-rows";
import { createClient } from "@/lib/supabase/server";
import { requireActiveMembership } from "@/lib/supabase/session";

export type RegisterShareInput = {
  module: ShareModule;
  recordType: string;
  recordId: string | null;
  recordLabel: string;
  channel: ShareChannel;
  mode: ShareMode;
  recipientKind: "cliente" | "outro" | "nao_informado";
  recipientClientId: string | null;
  recipientName: string | null;
  messageLength: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Registra um envio do botão "Compartilhar" (tabela share_events,
 * imutável, auditada). O texto da mensagem não é gravado — só o tamanho.
 *
 * Em Relatórios o envio também entra em report_shares, para continuar
 * aparecendo em "Compartilhamentos registrados" e na rastreabilidade do
 * relatório. Essa segunda gravação é secundária: se o perfil não puder
 * gravá-la (Visualizador), o envio principal continua registrado.
 */
export async function registerShare(input: RegisterShareInput): Promise<void> {
  const { organizationId, userId } = await requireActiveMembership();

  if (!(SHARE_MODULES as readonly string[]).includes(input.module)) throw new Error("Módulo inválido.");
  if (!(SHARE_CHANNELS as readonly string[]).includes(input.channel)) throw new Error("Canal inválido.");
  if (!(SHARE_MODES as readonly string[]).includes(input.mode)) throw new Error("Formato inválido.");
  if (!["cliente", "outro", "nao_informado"].includes(input.recipientKind)) throw new Error("Destinatário inválido.");

  const recordId = input.recordId && UUID.test(input.recordId) ? input.recordId : null;
  const recipientClientId =
    input.recipientClientId && UUID.test(input.recipientClientId) ? input.recipientClientId : null;
  const recipientName = input.recipientName?.trim().slice(0, 200) || null;

  const supabase = await createClient();
  const { error } = await supabase.from("share_events").insert({
    organization_id: organizationId,
    created_by: userId,
    module: input.module,
    record_type: input.recordType.slice(0, 60) || "registro",
    record_id: recordId,
    record_label: input.recordLabel.trim().slice(0, 200) || "Sem nome",
    channel: input.channel,
    mode: input.mode,
    recipient_kind: input.recipientKind,
    recipient_client_id: recipientClientId,
    recipient_name: recipientName,
    message_length: Math.max(0, Math.round(input.messageLength) || 0),
  });
  if (error) throw error;

  if (input.module === "relatorios" && recordId) {
    await bestEffort(
      supabase.from("report_shares").insert({
        report_id: recordId,
        organization_id: organizationId,
        shared_with_type: input.recipientKind === "cliente" ? "client" : "third_party",
        shared_with_name: recipientName,
        can_download: input.channel === "pdf",
        created_by: userId,
      }),
      "report_shares a partir do botão Compartilhar",
    );
    revalidatePath(`/relatorios/${recordId}`);
  }
}
