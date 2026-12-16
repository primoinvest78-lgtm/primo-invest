import { can, PERMISSION, type PermissionList } from "@/lib/auth/permissions";
import { pruneNotifications, syncInstitutionDigest } from "@/lib/data/institution-digest";
import { insertNotificationsOnce } from "@/lib/data/notifications";
import { createClient } from "@/lib/supabase/server";
import { bestEffort } from "@/lib/supabase/expect-rows";
import { todayInBrasilia } from "@/lib/utils/date-br";
import { addDaysISO, buildReminders, REMINDER_KINDS, type ReminderInput, type ReminderKind, type ReminderSetting } from "@/lib/utils/reminders";

/**
 * Lembretes automáticos (Etapa 6a). Roda UMA vez por pessoa por dia, na
 * primeira página que ela abre (marca em reminder_runs). Lê só o que é da
 * pessoa — clientes de que é assessora e operações de que é responsável;
 * operações sem responsável vão para quem é Administrador ou Gestor — e
 * grava os avisos no sino e, nos tipos marcados, as tarefas.
 * Falha aqui nunca derruba a navegação.
 */

const UNPAID = ["paid", "exempt", "cancelled", "amortized"];

export async function getReminderSettings(organizationId: string): Promise<ReminderSetting[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reminder_settings")
    .select("kind, enabled, days_before, create_task")
    .eq("organization_id", organizationId);
  if (error) throw error;
  const rows = (data ?? []) as { kind: ReminderKind; enabled: boolean; days_before: number; create_task: boolean }[];
  return REMINDER_KINDS.map((k) => rows.find((r) => r.kind === k))
    .filter(Boolean)
    .map((r) => ({ kind: r!.kind, enabled: r!.enabled, daysBefore: r!.days_before, createTask: r!.create_task }));
}

export async function syncReminders(organizationId: string, userId: string, role: string, permissions: PermissionList): Promise<void> {
  const supabase = await createClient();
  const today = todayInBrasilia();

  // Uma vez por dia: a marca é única por pessoa e data.
  const { error: runError } = await supabase.from("reminder_runs").insert({ organization_id: organizationId, run_date: today });
  if (runError) {
    // 23505 = já rodou hoje; qualquer outra falha fica registrada.
    if (runError.code !== "23505") console.error("[lembretes] não foi possível marcar a execução do dia:", runError.code, runError.message);
    return;
  }

  // Avisos gerais da Primo Invest e limpeza do sino cheio (também uma vez por dia).
  await syncInstitutionDigest(organizationId, userId, role, permissions).catch((e) => console.error("[avisos gerais] falhou:", e));
  await pruneNotifications(userId).catch((e) => console.error("[sino] limpeza falhou:", e));

  const settings = await getReminderSettings(organizationId);
  if (!settings.some((s) => s.enabled)) return;
  const enabled = (k: ReminderKind) => settings.find((s) => s.kind === k && s.enabled);
  const isManager = role === "admin" || role === "manager";
  const maxDays = Math.max(0, ...settings.map((s) => s.daysBefore));

  // Clientes de que a pessoa é assessora.
  const { data: myClients, error: myClientsError } = await supabase
    .from("clients")
    .select("id, full_name, birth_date, status, created_at")
    .eq("organization_id", organizationId)
    .eq("assigned_advisor_id", userId);
  if (myClientsError) throw myClientsError;
  const clients = (myClients ?? []) as { id: string; full_name: string; birth_date: string | null; status: string; created_at: string }[];
  const clientIds = clients.map((c) => c.id);
  const clientName = new Map(clients.map((c) => [c.id, c.full_name]));

  const input: ReminderInput = { today, installments: [], documents: [], assemblies: [], riskProfiles: [], contacts: [], birthdays: [] };

  if (enabled("installment_due")) {
    let q = supabase
      .from("consortium_contracts")
      .select("id, client_id, group_number, quota_number, responsible_id, client:clients(full_name)")
      .eq("organization_id", organizationId)
      .not("status", "in", "(proposal,cancelled,transferred)");
    q = isManager ? q.or(`responsible_id.eq.${userId},responsible_id.is.null`) : q.eq("responsible_id", userId);
    const { data: contracts, error: contractsError } = await q;
    if (contractsError) throw contractsError;
    type K = { id: string; client_id: string | null; group_number: string | null; quota_number: string | null; client: { full_name: string } | null };
    const ks = (contracts ?? []) as unknown as K[];
    if (ks.length) {
      const { data: inst, error: instError } = await supabase
        .from("consortium_installments")
        .select("id, consortium_contract_id, installment_number, due_date, amount, status")
        .in("consortium_contract_id", ks.map((k) => k.id))
        .gte("due_date", today)
        .lte("due_date", addDaysISO(today, maxDays));
      if (instError) throw instError;
      const byId = new Map(ks.map((k) => [k.id, k]));
      input.installments = ((inst ?? []) as { id: string; consortium_contract_id: string; installment_number: number; due_date: string; amount: number | string; status: string }[])
        .filter((i) => !UNPAID.includes(i.status))
        .map((i) => {
          const k = byId.get(i.consortium_contract_id)!;
          return {
            id: i.id,
            contractId: k.id,
            clientId: k.client_id,
            clientName: k.client?.full_name ?? "Cliente",
            contractLabel: `Grupo ${k.group_number ?? "?"} · cota ${k.quota_number ?? "?"}`,
            number: i.installment_number,
            dueDate: i.due_date,
            amount: Number(i.amount ?? 0),
          };
        });
    }
  }

  if (enabled("document_expiring") && clientIds.length) {
    const { data: docs, error: docsError } = await supabase
      .from("documents")
      .select("id, client_id, name, expires_at, status")
      .eq("organization_id", organizationId)
      .in("client_id", clientIds)
      .not("expires_at", "is", null)
      .gte("expires_at", today)
      .lte("expires_at", addDaysISO(today, maxDays));
    if (docsError) throw docsError;
    input.documents = ((docs ?? []) as { id: string; client_id: string | null; name: string; expires_at: string; status: string }[])
      .filter((d) => d.status !== "archived")
      .map((d) => ({ id: d.id, clientId: d.client_id, clientName: (d.client_id && clientName.get(d.client_id)) || "Cliente", name: d.name, expiresAt: d.expires_at.slice(0, 10) }));
  }

  if (enabled("assembly_soon") && can(permissions, PERMISSION.engineOperate)) {
    const { data: asm, error: asmError } = await supabase
      .from("consortium_assemblies")
      .select("id, assembly_number, assembly_date")
      .eq("organization_id", organizationId)
      .gte("assembly_date", today)
      .lte("assembly_date", addDaysISO(today, maxDays));
    if (asmError) throw asmError;
    input.assemblies = ((asm ?? []) as { id: string; assembly_number: number | null; assembly_date: string }[]).map((a) => ({
      id: a.id,
      date: a.assembly_date.slice(0, 10),
      label: `Assembleia ${a.assembly_number ?? ""}`.trim(),
    }));
  }

  if (enabled("risk_profile_expiring") && clientIds.length) {
    const { data: rp, error: rpError } = await supabase
      .from("client_risk_profiles")
      .select("client_id, valid_from, valid_until, created_at")
      .in("client_id", clientIds)
      .order("valid_from", { ascending: false })
      .order("created_at", { ascending: false });
    if (rpError) throw rpError;
    const latest = new Map<string, string | null>();
    for (const r of (rp ?? []) as { client_id: string; valid_until: string | null }[]) if (!latest.has(r.client_id)) latest.set(r.client_id, r.valid_until);
    input.riskProfiles = [...latest.entries()]
      .filter(([, until]) => until)
      .map(([id, until]) => ({ clientId: id, clientName: clientName.get(id) ?? "Cliente", validUntil: until!.slice(0, 10) }));
  }

  if (enabled("client_no_contact") && clientIds.length) {
    const { data: inter, error: interError } = await supabase
      .from("interactions")
      .select("client_id, occurred_at")
      .in("client_id", clientIds)
      .order("occurred_at", { ascending: false });
    if (interError) throw interError;
    const last = new Map<string, string>();
    for (const i of (inter ?? []) as { client_id: string; occurred_at: string }[]) if (!last.has(i.client_id)) last.set(i.client_id, todayInBrasilia(new Date(i.occurred_at)));
    input.contacts = clients
      .filter((c) => c.status === "active")
      .map((c) => ({ clientId: c.id, clientName: c.full_name, lastContact: last.get(c.id) ?? null, createdOn: todayInBrasilia(new Date(c.created_at)) }));
  }

  if (enabled("client_birthday")) {
    input.birthdays = clients.filter((c) => c.birth_date).map((c) => ({ clientId: c.id, clientName: c.full_name, birthDate: c.birth_date!.slice(0, 10) }));
  }

  const reminders = buildReminders(input, settings);
  if (!reminders.length) return;

  await insertNotificationsOnce(
    reminders.map((r) => ({
        organization_id: organizationId,
        user_id: userId,
        title: r.title,
        message: r.message,
        notification_type: `lembrete_${r.kind}`,
        href: r.href,
        severity: r.severity,
        source_module: "Lembretes",
        dedupe_key: r.dedupeKey,
      })),
    "lembretes do dia",
  );

  // Tarefas: não repete a mesma (marca gravada na descrição).
  const drafts = reminders.flatMap((r) => r.tasks);
  if (!drafts.length) return;
  const { data: existing, error: existingError } = await supabase
    .from("tasks")
    .select("description")
    .eq("organization_id", organizationId)
    .eq("assigned_to", userId)
    .ilike("description", "%[lembrete:%");
  if (existingError) throw existingError;
  const seen = new Set(((existing ?? []) as { description: string | null }[]).map((t) => t.description ?? ""));
  const fresh = drafts.filter((d) => ![...seen].some((s) => s.includes(d.key)));
  if (!fresh.length) return;
  await bestEffort(
    supabase.from("tasks").insert(
      fresh.map((d) => ({
        organization_id: organizationId,
        assigned_to: userId,
        title: d.title,
        description: d.description,
        due_at: `${d.dueDate}T12:00:00-03:00`,
        priority: d.priority,
        status: "pending",
        category: d.category,
        client_id: d.clientId,
        consortium_contract_id: d.contractId,
        document_id: d.documentId,
      })),
    ),
    "tarefas dos lembretes",
  );
}
