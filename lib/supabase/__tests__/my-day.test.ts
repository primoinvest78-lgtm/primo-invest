import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildMyDay, daysBetween, type MyDayInput } from "../../utils/my-day.ts";

const empty: MyDayInput = { today: "2026-11-29", tasks: [], installments: [], proposals: [], opportunities: [], leads: [], clientsNoContact: [], riskExpired: [] };

describe("Meu dia", () => {
  it("dias entre datas", () => assert.equal(daysBetween("2026-11-20", "2026-11-29"), 9));
  it("só entra o que passou da regra, do mais urgente ao menos", () => {
    const r = buildMyDay({
      ...empty,
      tasks: [
        { id: "t1", title: "Ligar para Ana", dueDate: "2026-11-25", priority: "normal" },
        { id: "t2", title: "Futura", dueDate: "2026-12-10", priority: "high" },
        { id: "t3", title: "Hoje", dueDate: "2026-11-29", priority: "normal" },
      ],
      installments: [{ id: "i1", contractId: "k1", clientName: "Bia", number: 3, dueDate: "2026-11-20", amount: 1000 }],
      proposals: [
        { id: "p1", number: "PRO-2026-0001", opportunityId: "o1", clientName: "Caio", sentOn: "2026-11-10", amount: 100000 },
        { id: "p2", number: "PRO-2026-0002", opportunityId: "o1", clientName: "Caio", sentOn: "2026-11-27", amount: 1 },
      ],
      opportunities: [
        { id: "o1", title: "Carta imóvel", expectedClose: "2026-11-01", updatedOn: "2026-11-28", value: 200000 },
        { id: "o2", title: "Recente", expectedClose: null, updatedOn: "2026-11-25", value: null },
      ],
      leads: [{ id: "l1", name: "Novo há 5", createdOn: "2026-11-24", status: "Novo" }],
      clientsNoContact: [{ id: "c1", name: "Dani", lastContact: "2026-08-01", createdOn: "2025-01-01" }],
      riskExpired: [{ clientId: "c2", clientName: "Edu", validUntil: "2026-10-01" }],
    });
    assert.equal(r.total, 8); // t1, t3, i1, p1, o1, l1, c1, risco
    assert.equal(r.items[0].id, "inst-i1"); // parcela atrasada 9 dias = 93
    assert.ok(r.items.some((i) => i.id === "task-t3" && i.reason === "Vence hoje"));
    assert.ok(!r.items.some((i) => i.id === "task-t2" || i.id === "prop-p2" || i.id === "opp-o2"));
    assert.equal(r.byKind.proposal, 1);
  });
  it("limite de itens, total completo", () => {
    const tasks = Array.from({ length: 20 }, (_, i) => ({ id: String(i), title: `T${i}`, dueDate: "2026-11-28", priority: "normal" }));
    const r = buildMyDay({ ...empty, tasks }, 5);
    assert.equal(r.items.length, 5);
    assert.equal(r.total, 20);
  });
});
