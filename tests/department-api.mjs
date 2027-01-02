// Exercise view-only operators across departments on disposable local SQL.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { password, login, client, checks } from "./isolated-client.mjs";
const admin = await login("superadmin");
const directory = await admin("employees");
const reads = {
  "operations/lots": "SPLQ",
  "operations/output": "SPLQ",
  "operations/orders": "SP",
  "operations/customers": "S",
  "operations/sales": "S",
  "store/materials": "S",
  "shipping/all": "S",
  "bottling/pallets": "SQ",
  "bottling/products": "P",
  "lab/results": "L",
  "manager/pending-approvals": "Q",
  planning: "SP",
  recalls: "Q",
  "reports/dashboard-stats": "",
  "scrap/pending": "Q",
  employees: "",
};
const writes = {
  Storekeeper: [
    "operations/purchases",
    "planning/orders/1/stage",
    "operations/sales",
    "bottling/dispatch",
  ],
  ProductionManager: ["planning/recipes", "production/start-batch"],
  LabTech: ["lab/submit-result"],
  QualityManager: ["manager/decision", "recalls", "scrap/quality-decision"],
};
for (const endpoint of Object.keys(reads)) {
  await client()(endpoint, undefined, 401);
  await admin(endpoint);
}
for (const [name, paths] of Object.entries(writes)) {
  const role = directory.roles.find((r) => r.name === name);
  assert.equal(role.scopes.length, paths.length);
  const username = "operator" + randomUUID().slice(0, 8);
  await admin("auth/register", {
    username,
    password,
    roleId: role.id,
    fullName: "Viewer " + name,
    disabledWrites: role.scopes,
  });
  const operator = await login(username);
  for (const [endpoint, owners] of Object.entries(reads))
    await operator(endpoint, undefined, owners.includes(name[0]) ? 200 : 403);
  for (const endpoint of paths) await operator(endpoint, {}, 403);
  const entry = (await admin("employees")).employees.find(
    (e) => e.username === username,
  );
  await admin("employees/" + entry.id + "/access", {
    active: false,
    roleId: role.id,
    version: entry.version,
    reason: "End of test",
    disabledWrites: role.scopes,
  });
  await operator("operations/output", undefined, 401);
}
console.log(
  "PASS",
  checks(),
  "HTTP department checks including suspended sessions",
);
