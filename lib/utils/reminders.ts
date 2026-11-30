/**
 * Lembretes automáticos da equipe (Etapa 6a) — funções puras.
 * Recebem o que é de UMA pessoa (já filtrado pelo banco) e a configuração,
 * e devolvem os avisos do sino (um por tipo, com a contagem) e as tarefas
 * a criar. Datas "AAAA-MM-DD" no horário de Brasília.
 */

export const REMINDER_KINDS = [
  "installment_due",
  "document_expiring",
  "assembly_soon",
  "risk_profile_expiring",
  "client_no_contact",
  "client_birthday",
] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export const REMINDER_LABEL: Record<ReminderKind, { name: string; help: string; daysLabel: string; canCreateTask: boolean }> = {
  installment_due: { name: "Parcela do cliente vencendo", help: "Parcelas em aberto das operações de que você é responsável.", daysLabel: "dias antes do vencimento", canCreateTask: true },
  document_expiring: { name: "Documento vencendo", help: "Documentos com validade dos seus clientes.", daysLabel: "dias antes de vencer", canCreateTask: true },
  assembly_soon: { name: "Assembleia próxima", help: "Assembleias cadastradas na Conferência de apuração (para quem opera a conferência).", daysLabel: "dias antes", canCreateTask: false },
  risk_profile_expiring: { name: "Perfil de risco vencendo", help: "Avaliação de suitability dos seus clientes vencida ou perto de vencer.", daysLabel: "dias antes de vencer", canCreateTask: false },
  client_no_contact: { name: "Cliente sem contato", help: "Seus clientes ativos sem nenhum contato registrado há muito tempo.", daysLabel: "dias sem contato", canCreateTask: false },
  client_birthday: { name: "Aniversário do cliente", help: "Aniversário dos seus clientes (0 = só no dia).", daysLabel: "dias antes", canCreateTask: false },
};

export type ReminderSetting = { kind: ReminderKind; enabled: boolean; daysBefore: number; createTask: boolean };

export type ReminderInput = {
  today: string;
  installments: { id: string; contractId: string; clientId: string | null; clientName: string; contractLabel: string; number: number; dueDate: string; amount: number }[];
  documents: { id: string; clientId: string | null; clientName: string; name: string; expiresAt: string }[];
  assemblies: { id: string; date: string; label: string }[];
  riskProfiles: { clientId: string; clientName: string; validUntil: string }[];
  contacts: { clientId: string; clientName: string; lastContact: string | null; createdOn: string }[];
  birthdays: { clientId: string; clientName: string; birthDate: string }[];
};

export type TaskDraft = {
  /** Marca gravada na descrição para não criar a mesma tarefa duas vezes. */
  key: string;
  title: string;
  description: string;
  dueDate: string;
  category: "cobranca" | "documentacao";
  priority: "normal" | "high";
  clientId: string | null;
  contractId: string | null;
  documentId: string | null;
};

export type Reminder = {
  kind: ReminderKind;
  title: string;
  message: string;
  href: string;
  severity: "info" | "aviso" | "critico";
  dedupeKey: string;
  count: number;
  tasks: TaskDraft[];
};

export function addDaysISO(date: string, n: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

const fmt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Próximo aniversário (AAAA-MM-DD) a partir de hoje; 29/02 vira 28/02 em ano comum. */
export function nextBirthday(birthDate: string, today: string): string {
  const y = Number(today.slice(0, 4));
  const md = birthDate.slice(5, 10);
  const build = (year: number) => {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return `${year}-${md === "02-29" && !leap ? "02-28" : md}`;
  };
  const thisYear = build(y);
  return thisYear >= today ? thisYear : build(y + 1);
}

export function buildReminders(input: ReminderInput, settings: ReminderSetting[]): Reminder[] {
  const out: Reminder[] = [];
  const t = input.today;
  const on = (k: ReminderKind) => settings.find((s) => s.kind === k && s.enabled);

  const s1 = on("installment_due");
  if (s1) {
    const limit = addDaysISO(t, s1.daysBefore);
    const list = input.installments.filter((i) => i.dueDate >= t && i.dueDate <= limit).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (list.length) {
      const total = list.reduce((s, i) => s + i.amount, 0);
      out.push({
        kind: "installment_due",
        title: `${plural(list.length, "parcela de cliente vence", "parcelas de clientes vencem")} até ${fmt(limit)}`,
        message: `${brl(total)} no total. A primeira: ${list[0].clientName}, ${fmt(list[0].dueDate)}.`,
        href: "/consorcios/parcelas",
        severity: "aviso",
        dedupeKey: `lembrete:installment_due:${t}`,
        count: list.length,
        tasks: s1.createTask
          ? list.map((i) => ({
              key: `[lembrete:parcela:${i.id}]`,
              title: `Lembrar ${i.clientName}: parcela ${i.number} vence ${fmt(i.dueDate)}`,
              description: `${i.contractLabel} · ${brl(i.amount)}. Use as mensagens prontas para avisar o cliente. [lembrete:parcela:${i.id}]`,
              dueDate: i.dueDate,
              category: "cobranca" as const,
              priority: "high" as const,
              clientId: i.clientId,
              contractId: i.contractId,
              documentId: null,
            }))
          : [],
      });
    }
  }

  const s2 = on("document_expiring");
  if (s2) {
    const limit = addDaysISO(t, s2.daysBefore);
    const list = input.documents.filter((d) => d.expiresAt >= t && d.expiresAt <= limit).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
    if (list.length) {
      out.push({
        kind: "document_expiring",
        title: `${plural(list.length, "documento de cliente vence", "documentos de clientes vencem")} até ${fmt(limit)}`,
        message: `O primeiro: ${list[0].name} (${list[0].clientName}), ${fmt(list[0].expiresAt)}.`,
        href: "/documentos/documentos",
        severity: "aviso",
        dedupeKey: `lembrete:document_expiring:${t}`,
        count: list.length,
        tasks: s2.createTask
          ? list.map((d) => ({
              key: `[lembrete:documento:${d.id}:${d.expiresAt}]`,
              title: `Pedir novo documento a ${d.clientName}: ${d.name} vence ${fmt(d.expiresAt)}`,
              description: `Solicite a versão atualizada antes do vencimento. [lembrete:documento:${d.id}:${d.expiresAt}]`,
              dueDate: d.expiresAt,
              category: "documentacao" as const,
              priority: "normal" as const,
              clientId: d.clientId,
              contractId: null,
              documentId: d.id,
            }))
          : [],
      });
    }
  }

  const s3 = on("assembly_soon");
  if (s3) {
    const limit = addDaysISO(t, s3.daysBefore);
    const list = input.assemblies.filter((a) => a.date >= t && a.date <= limit).sort((a, b) => a.date.localeCompare(b.date));
    if (list.length) {
      out.push({
        kind: "assembly_soon",
        title: `${plural(list.length, "assembleia", "assembleias")} até ${fmt(limit)}`,
        message: `A próxima: ${list[0].label}, ${fmt(list[0].date)}.`,
        href: "/cartas-de-credito/assembleias",
        severity: "info",
        dedupeKey: `lembrete:assembly_soon:${t}`,
        count: list.length,
        tasks: [],
      });
    }
  }

  const s4 = on("risk_profile_expiring");
  if (s4) {
    const limit = addDaysISO(t, s4.daysBefore);
    const list = input.riskProfiles.filter((r) => r.validUntil <= limit);
    if (list.length) {
      const expired = list.filter((r) => r.validUntil < t).length;
      out.push({
        kind: "risk_profile_expiring",
        title: `${plural(list.length, "perfil de risco para refazer", "perfis de risco para refazer")}`,
        message: `${expired ? `${plural(expired, "já vencido", "já vencidos")}; ` : ""}vencem até ${fmt(limit)}. Ex.: ${list[0].clientName}.`,
        href: "/clientes",
        severity: expired ? "aviso" : "info",
        dedupeKey: `lembrete:risk_profile_expiring:${t}`,
        count: list.length,
        tasks: [],
      });
    }
  }

  const s5 = on("client_no_contact");
  if (s5) {
    const cutoff = addDaysISO(t, -s5.daysBefore);
    const list = input.contacts.filter((c) => (c.lastContact ?? c.createdOn) <= cutoff);
    if (list.length) {
      out.push({
        kind: "client_no_contact",
        title: `${plural(list.length, "cliente", "clientes")} sem contato há mais de ${s5.daysBefore} dias`,
        message: `Ex.: ${list[0].clientName}. Registre um contato na ficha do cliente.`,
        href: "/crm",
        severity: "info",
        dedupeKey: `lembrete:client_no_contact:${t}`,
        count: list.length,
        tasks: [],
      });
    }
  }

  const s6 = on("client_birthday");
  if (s6) {
    const limit = addDaysISO(t, s6.daysBefore);
    const list = input.birthdays
      .map((b) => ({ ...b, next: nextBirthday(b.birthDate, t) }))
      .filter((b) => b.next <= limit)
      .sort((a, b) => a.next.localeCompare(b.next));
    if (list.length) {
      const todayList = list.filter((b) => b.next === t);
      out.push({
        kind: "client_birthday",
        title: todayList.length ? `Aniversário hoje: ${todayList.map((b) => b.clientName).join(", ")}` : `${plural(list.length, "aniversário", "aniversários")} até ${fmt(limit)}`,
        message: list.map((b) => `${b.clientName} (${fmt(b.next)})`).slice(0, 5).join(", "),
        href: "/clientes",
        severity: "info",
        dedupeKey: `lembrete:client_birthday:${t}`,
        count: list.length,
        tasks: [],
      });
    }
  }

  return out;
}
