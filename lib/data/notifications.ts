import { createClient } from "@/lib/supabase/server";
import { bestEffort } from "@/lib/supabase/expect-rows";
import { todayInBrasilia } from "@/lib/utils/date-br";

/**
 * Notificações internas. Cada pessoa só enxerga as próprias (RLS).
 * As notificações para outras pessoas nascem de gatilhos no banco
 * (migration 20260925000000_internal_notifications.sql); aqui ficam a
 * leitura e o resumo pessoal do dia.
 */

export type AppNotification = {
  id: string;
  title: string;
  message: string | null;
  type: string;
  href: string | null;
  severity: "info" | "aviso" | "critico";
  sourceModule: string | null;
  readAt: string | null;
  createdAt: string;
};

type Raw = {
  id: string;
  title: string;
  message: string | null;
  notification_type: string;
  href: string | null;
  severity: AppNotification["severity"];
  source_module: string | null;
  read_at: string | null;
  created_at: string;
};

const SELECT = "id, title, message, notification_type, href, severity, source_module, read_at, created_at";

function map(r: Raw): AppNotification {
  return {
    id: r.id,
    title: r.title,
    message: r.message,
    type: r.notification_type,
    href: r.href,
    severity: r.severity ?? "info",
    sourceModule: r.source_module,
    readAt: r.read_at,
    createdAt: r.created_at,
  };
}

export type NotificationSummary = { items: AppNotification[]; unread: number; total: number };

export async function getNotificationSummary(userId: string, limit = 12): Promise<NotificationSummary> {
  const supabase = await createClient();
  const [list, count, total] = await Promise.all([
    supabase.from("notifications").select(SELECT).eq("user_id", userId).order("created_at", { ascending: false }).limit(limit),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  if (list.error) throw list.error;
  return { items: ((list.data ?? []) as Raw[]).map(map), unread: count.count ?? 0, total: total.count ?? 0 };
}

export async function listNotifications(userId: string, filter: "todas" | "nao-lidas", limit = 200): Promise<AppNotification[]> {
  const supabase = await createClient();
  let q = supabase.from("notifications").select(SELECT).eq("user_id", userId).order("created_at", { ascending: false }).limit(limit);
  if (filter === "nao-lidas") q = q.is("read_at", null);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as Raw[]).map(map);
}

/**
 * Grava avisos sem repetir (mesma pessoa + mesma chave). Não dá para usar
 * "upsert … on conflict" aqui: o índice único de dedupe_key é PARCIAL
 * (where dedupe_key is not null) e o banco recusa esse on conflict — era
 * isso que fazia resumo do dia, lembretes e avisos gerais falharem em
 * silêncio. Então: lê as chaves que já existem e insere só as novas.
 */
export async function insertNotificationsOnce(rows: Record<string, unknown>[], context: string): Promise<number> {
  if (!rows.length) return 0;
  const supabase = await createClient();
  const byUser = new Map<string, Record<string, unknown>[]>();
  for (const r of rows) {
    const u = String(r.user_id);
    if (!byUser.has(u)) byUser.set(u, []);
    byUser.get(u)!.push(r);
  }
  let inserted = 0;
  for (const [userId, list] of byUser) {
    const keys = list.map((r) => r.dedupe_key).filter((k): k is string => typeof k === "string");
    let existing = new Set<string>();
    if (keys.length) {
      const { data, error } = await supabase.from("notifications").select("dedupe_key").eq("user_id", userId).in("dedupe_key", keys);
      if (error) {
        console.error(`[notificações] ${context}: não foi possível ler as chaves`, error.code, error.message);
        continue;
      }
      existing = new Set(((data ?? []) as { dedupe_key: string }[]).map((d) => d.dedupe_key));
    }
    const fresh = list.filter((r) => typeof r.dedupe_key !== "string" || !existing.has(r.dedupe_key as string));
    if (!fresh.length) continue;
    const { error } = await supabase.from("notifications").insert(fresh);
    if (error) {
      // 23505 = outra aba gravou a mesma chave ao mesmo tempo; não é falha.
      if (error.code !== "23505") console.error(`[notificações] ${context}:`, error.code, error.message);
      continue;
    }
    inserted += fresh.length;
  }
  return inserted;
}

/** Data de hoje no fuso de Brasília (AAAA-MM-DD). */
export { todayInBrasilia };

/**
 * Resumo pessoal do dia: tarefas atrasadas e tarefas de hoje atribuídas
 * a você. Criado no máximo uma vez por dia (chave de deduplicação com a
 * data), só quando há algo a avisar.
 */
export async function syncPersonalDigest(organizationId: string, userId: string): Promise<void> {
  const supabase = await createClient();

  // Limpeza automática: avisos já lidos há mais de 30 dias não acumulam.
  await bestEffort(
    supabase
      .from("notifications")
      .delete()
      .eq("user_id", userId)
      .lt("read_at", new Date(Date.now() - 30 * 86_400_000).toISOString()),
    "limpeza de avisos lidos há mais de 30 dias",
  );
  const today = todayInBrasilia();
  const startOfToday = `${today}T00:00:00-03:00`;
  const startOfTomorrow = new Date(Date.parse(startOfToday) + 86_400_000).toISOString();

  const { data, error } = await supabase
    .from("tasks")
    .select("id, due_at, status")
    .eq("organization_id", organizationId)
    .eq("assigned_to", userId)
    .not("status", "in", "(completed,cancelled)")
    .lt("due_at", startOfTomorrow);
  if (error) {
    console.error("[notificações] resumo do dia não pôde ler as tarefas:", error.code, error.message);
    return;
  }
  const rows = (data ?? []) as { id: string; due_at: string; status: string }[];
  const startMs = Date.parse(startOfToday);
  const overdue = rows.filter((t) => Date.parse(t.due_at) < startMs).length;
  const dueToday = rows.length - overdue;

  const inserts: Record<string, unknown>[] = [];
  if (overdue > 0) {
    inserts.push({
      organization_id: organizationId,
      user_id: userId,
      title: overdue === 1 ? "Você tem 1 tarefa atrasada" : `Você tem ${overdue} tarefas atrasadas`,
      message: "Tarefas com prazo vencido atribuídas a você.",
      notification_type: "resumo_tarefas_atrasadas",
      href: "/tarefas?dueBucket=overdue",
      severity: "aviso",
      source_module: "Tarefas",
      dedupe_key: `resumo:atrasadas:${today}`,
    });
  }
  if (dueToday > 0) {
    inserts.push({
      organization_id: organizationId,
      user_id: userId,
      title: dueToday === 1 ? "1 tarefa vence hoje" : `${dueToday} tarefas vencem hoje`,
      message: "Tarefas atribuídas a você com prazo para hoje.",
      notification_type: "resumo_tarefas_hoje",
      href: "/tarefas?dueBucket=today",
      severity: "info",
      source_module: "Tarefas",
      dedupe_key: `resumo:hoje:${today}`,
    });
  }
  if (inserts.length) await insertNotificationsOnce(inserts, "resumo pessoal do dia");
}
