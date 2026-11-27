import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { calendarDaysFromToday, todayInBrasilia } from "../../utils/date-br.ts";

// 27/11/2026 às 22h30 em Brasília = 28/11/2026 01:30 UTC (o caso que errava).
const LATE_NIGHT = new Date("2026-11-28T01:30:00Z");
// 27/11/2026 às 10h em Brasília.
const MORNING = new Date("2026-11-27T13:00:00Z");

describe("datas no horário de Brasília", () => {
  it("hoje à noite continua sendo hoje (não amanhã, como em UTC)", () => {
    assert.equal(todayInBrasilia(LATE_NIGHT), "2026-11-27");
  });

  it("vencimento hoje = 0 dias, de manhã e à noite", () => {
    assert.equal(calendarDaysFromToday("2026-11-27", MORNING), 0);
    assert.equal(calendarDaysFromToday("2026-11-27", LATE_NIGHT), 0);
  });

  it("ontem = -1 e amanhã = 1", () => {
    assert.equal(calendarDaysFromToday("2026-11-26", MORNING), -1);
    assert.equal(calendarDaysFromToday("2026-11-28", LATE_NIGHT), 1);
  });

  it("data e hora ISO usa o dia em Brasília", () => {
    // 28/11 02:00 UTC = 27/11 23:00 em Brasília → hoje.
    assert.equal(calendarDaysFromToday("2026-11-28T02:00:00Z", MORNING), 0);
  });
});
