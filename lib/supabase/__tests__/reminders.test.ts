import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildReminders, nextBirthday, REMINDER_KINDS, type ReminderInput, type ReminderSetting } from "../../utils/reminders.ts";

const all = (over: Partial<Record<string, Partial<ReminderSetting>>> = {}): ReminderSetting[] =>
  REMINDER_KINDS.map((k) => ({ kind: k, enabled: true, daysBefore: { installment_due: 3, document_expiring: 15, assembly_soon: 5, risk_profile_expiring: 30, client_no_contact: 60, client_birthday: 0 }[k], createTask: k === "installment_due" || k === "document_expiring", ...over[k] }));

const input: ReminderInput = {
  today: "2026-11-29",
  installments: [
    { id: "i1", contractId: "k1", clientId: "c1", clientName: "Ana", contractLabel: "Grupo 1 · cota 2", number: 5, dueDate: "2026-12-01", amount: 1000 },
    { id: "i2", contractId: "k1", clientId: "c1", clientName: "Ana", contractLabel: "Grupo 1 · cota 2", number: 6, dueDate: "2026-12-10", amount: 1000 },
    { id: "i3", contractId: "k2", clientId: "c2", clientName: "Bia", contractLabel: "Grupo 3 · cota 4", number: 2, dueDate: "2026-11-28", amount: 500 },
  ],
  documents: [{ id: "d1", clientId: "c1", clientName: "Ana", name: "RG", expiresAt: "2026-12-10" }],
  assemblies: [{ id: "a1", date: "2026-12-02", label: "Assembleia 12 · grupo 1" }],
  riskProfiles: [
    { clientId: "c1", clientName: "Ana", validUntil: "2026-11-01" },
    { clientId: "c2", clientName: "Bia", validUntil: "2027-06-01" },
  ],
  contacts: [
    { clientId: "c1", clientName: "Ana", lastContact: "2026-11-20", createdOn: "2025-01-01" },
    { clientId: "c2", clientName: "Bia", lastContact: null, createdOn: "2026-01-01" },
  ],
  birthdays: [
    { clientId: "c1", clientName: "Ana", birthDate: "1980-11-29" },
    { clientId: "c2", clientName: "Bia", birthDate: "1990-12-01" },
  ],
};

describe("Lembretes — montagem", () => {
  it("só o que cai na janela de cada tipo", () => {
    const r = buildReminders(input, all());
    const by = Object.fromEntries(r.map((x) => [x.kind, x]));
    assert.equal(by.installment_due.count, 1); // 01/12 (10/12 fora; 28/11 já passou)
    assert.equal(by.document_expiring.count, 1);
    assert.equal(by.assembly_soon.count, 1);
    assert.equal(by.risk_profile_expiring.count, 1); // Ana, vencido
    assert.equal(by.client_no_contact.count, 1); // Bia, criada há > 60 dias sem contato
    assert.equal(by.client_birthday.title, "Aniversário hoje: Ana");
  });
  it("tarefas só para os tipos marcados, com marca para não repetir", () => {
    const r = buildReminders(input, all());
    const inst = r.find((x) => x.kind === "installment_due")!;
    assert.equal(inst.tasks.length, 1);
    assert.equal(inst.tasks[0].key, "[lembrete:parcela:i1]");
    assert.ok(inst.tasks[0].description.includes(inst.tasks[0].key));
    assert.equal(r.find((x) => x.kind === "assembly_soon")!.tasks.length, 0);
    const noTask = buildReminders(input, all({ installment_due: { createTask: false } }));
    assert.equal(noTask.find((x) => x.kind === "installment_due")!.tasks.length, 0);
  });
  it("tipo desligado não aparece; aviso um por tipo e por dia", () => {
    const r = buildReminders(input, all({ client_birthday: { enabled: false } }));
    assert.equal(r.some((x) => x.kind === "client_birthday"), false);
    assert.equal(r.find((x) => x.kind === "installment_due")!.dedupeKey, "lembrete:installment_due:2026-11-29");
  });
  it("aniversário: próximo, com 29/02 em ano comum", () => {
    assert.equal(nextBirthday("1980-02-29", "2027-01-10"), "2027-02-28");
    assert.equal(nextBirthday("1980-03-01", "2026-11-29"), "2027-03-01");
    assert.equal(nextBirthday("1980-11-29", "2026-11-29"), "2026-11-29");
  });
});
