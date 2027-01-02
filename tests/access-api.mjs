// Check live changes to the same employee across multiple sessions.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { base, password, client, login, checks } from "./isolated-client.mjs";
const prefix = randomUUID().slice(0, 8);
const admin = await login("superadmin");
const directory = () => admin("employees");
const initial = await directory();
const role = (name) => initial.roles.find((r) => r.name === name).id;
const username = "qa" + prefix;
const staff = {
  username,
  fullName: "Access check",
  roleId: role("Storekeeper"),
  password,
};
await client()("employees", undefined, 401);
await admin("auth/register", { ...staff, password: "short" }, 400);
await admin("auth/register", staff);
const record = async () =>
  (await directory()).employees.find((e) => e.username === username);
const employee = await record();
assert(!Object.keys(employee).some((k) => /hash|password|token/i.test(k)));
const path = "employees/" + employee.id + "/access";
const update = {
  active: true,
  reason: "Training shift",
  version: employee.version,
  roleId: staff.roleId,
  disabledWrites: ["sales"],
};
const store = await login(username);
await store("employees", undefined, 403);
await store(path, update, 403);
await admin("employees/" + initial.currentId + "/access", update, 409);
await admin(path, { ...update, disabledWrites: ["release"] }, 400);
await admin(path, update);
await admin(path, update, 409);
await store("operations/lots", undefined, 401);
const limited = await login(username);
await limited("operations/sales");
await limited("operations/customers", { name: "Customer", area: "City" }, 403);
await limited("operations/purchases", {
  requestId: randomUUID(),
  materialName: "PET " + prefix,
  supplierName: "Test vendor",
  quantity: 100,
  unit: "pcs",
  reason: "Sample",
});
await admin(path, {
  ...update,
  version: ++update.version,
  roleId: role("GeneralManager"),
  disabledWrites: ["rework"],
});
await limited("operations/lots", undefined, 401);
const manager = await login(username);
await manager("reports/dashboard-stats");
await manager("scrap/approve-rework/1", {}, 403);
await manager("operations/customers", {}, 403);
const newPassword = randomUUID();
await manager(
  "auth/password",
  { currentPassword: password, newPassword: password },
  400,
);
await manager("auth/password", { currentPassword: password, newPassword });
await manager("reports/dashboard-stats", undefined, 401);
update.version = (await record()).version;
await admin(path, { ...update, active: false });
await manager("reports/dashboard-stats", undefined, 401);
assert.equal((await record()).active, false);
await client()("auth/login", { username, password: newPassword }, 400);
await client()("auth/login", { username: "superadmin", password }, 429);
assert((await directory()).changes.some((c) => c.details.includes(username)));
assert(!JSON.stringify(await directory()).includes(newPassword));
const res = await fetch(base + "/employees");
assert.equal(res.headers.get("cache-control"), "no-store");
assert.equal(res.headers.get("x-frame-options"), "DENY");
console.log(
  "PASS",
  checks(),
  "access checks including role changes, revocation, audit and login limits",
);
