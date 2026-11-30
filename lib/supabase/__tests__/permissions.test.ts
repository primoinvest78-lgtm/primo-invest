import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ALL_PERMISSIONS, can, PERMISSION } from "../../auth/permissions.ts";

describe("Matriz de permissões — consulta no app", () => {
  it("só concede o que está na lista vinda da matriz", () => {
    const finance = ["payments.write"];
    assert.equal(can(finance, PERMISSION.paymentsWrite), true);
    assert.equal(can(finance, PERMISSION.usersWrite), false);
  });

  it("sem lista (sessão sem permissões) não concede nada", () => {
    assert.equal(can([], PERMISSION.auditRead), false);
    assert.equal(can(null, PERMISSION.auditRead), false);
    assert.equal(can(undefined, PERMISSION.auditRead), false);
  });

  it("catálogo do app bate com as 15 permissões em uso no banco", () => {
    assert.deepEqual([...ALL_PERMISSIONS].sort(), [
      "audit.read",
      "client_portal.write",
      "clients.correct_document",
      "commercial.targets",
      "consortium_engine.govern",
      "consortium_engine.operate",
      "finance.close",
      "finance.read",
      "finance.write",
      "integrations.write",
      "organization.write",
      "payments.write",
      "reports.manage",
      "users.read",
      "users.write",
    ]);
  });
});
