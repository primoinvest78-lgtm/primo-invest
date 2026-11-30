import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { byMember, funnel, monthlyCredit, summarize, type PerfData } from "../../utils/commercial-performance.ts";

const data: PerfData = {
  operations: [
    { memberId: "ana", date: "2026-11-05", credit: 300000 },
    { memberId: "ana", date: "2026-11-20", credit: 200000 },
    { memberId: "bia", date: "2026-11-10", credit: 100000 },
    { memberId: "bia", date: "2026-10-10", credit: 999999 },
    { memberId: null, date: "2026-11-11", credit: 50000 },
  ],
  opportunities: [
    { memberId: "ana", createdOn: "2026-11-01", closedOn: "2026-11-11", status: "won" },
    { memberId: "ana", createdOn: "2026-10-20", closedOn: "2026-11-19", status: "won" },
    { memberId: "ana", createdOn: "2026-11-02", closedOn: "2026-11-04", status: "lost" },
    { memberId: "bia", createdOn: "2026-11-03", closedOn: null, status: "open" },
  ],
  proposals: [
    { memberId: "ana", sentOn: "2026-11-02", decidedOn: "2026-11-08", status: "accepted" },
    { memberId: "ana", sentOn: "2026-11-03", decidedOn: "2026-11-09", status: "rejected" },
    { memberId: "bia", sentOn: "2026-11-04", decidedOn: null, status: "sent" },
  ],
  leads: [
    { memberId: "ana", createdOn: "2026-11-01", convertedOn: "2026-11-15" },
    { memberId: "bia", createdOn: "2026-11-02", convertedOn: null },
  ],
  targets: [
    { memberId: "ana", month: "2026-11", credit: 400000, operations: 4 },
    { memberId: "bia", month: "2026-11", credit: 200000, operations: 2 },
  ],
};

describe("Desempenho comercial — resumo", () => {
  it("pessoa: crédito × meta, operações, propostas, conversão e tempo de venda", () => {
    const s = summarize(data, "2026-11", "ana");
    assert.equal(s.creditSold, 500000);
    assert.equal(s.creditPct, 125);
    assert.equal(s.operations, 2);
    assert.equal(s.operationsPct, 50);
    assert.equal(s.proposalsSent, 2);
    assert.equal(s.proposalsAccepted, 1);
    assert.equal(s.acceptanceRate, 50);
    assert.equal(s.opportunitiesWon, 2);
    assert.equal(s.opportunitiesLost, 1);
    assert.equal(s.winRate, 66.7);
    assert.equal(s.avgDaysToWin, 20); // (10 + 30) / 2
    assert.equal(s.leadsConverted, 1);
  });
  it("equipe soma todos (inclusive operação sem responsável) e todas as metas", () => {
    const s = summarize(data, "2026-11", null);
    assert.equal(s.creditSold, 650000);
    assert.equal(s.creditTarget, 600000);
    assert.equal(s.creditPct, 108.3);
    assert.equal(s.acceptanceRate, 50);
  });
  it("sem meta, percentual é nulo", () => {
    assert.equal(summarize(data, "2026-10", "bia").creditPct, null);
  });
});

describe("Desempenho comercial — listas", () => {
  it("ranking por pessoa, maior crédito primeiro", () => {
    assert.deepEqual(byMember(data, "2026-11").map((r) => r.memberId), ["ana", "bia"]);
  });
  it("série mensal e funil", () => {
    assert.deepEqual(monthlyCredit(data, ["2026-10", "2026-11"], "bia"), [
      { key: "2026-10", credit: 999999, target: 0 },
      { key: "2026-11", credit: 100000, target: 200000 },
    ]);
    assert.deepEqual(funnel(summarize(data, "2026-11", null)).map((f) => f.total), [2, 3, 3, 1, 4]);
  });
});
