// Exercises an isolated freshly migrated SQL Server through the real HTTP roles.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
const {
  ERP_TEST_API: base,
  Seed__SuperAdminPassword: password,
  ERP_TEST_CONTAINER: container,
  SQLCMDPASSWORD,
} = process.env;
assert.match(base || "", /^http:\/\/127\.0\.0\.1:\d+\/api\/v1$/);
assert.ok(password && container && SQLCMDPASSWORD);
function sql(query) {
  return execFileSync(
    "docker",
    [
      "exec",
      "-e",
      "SQLCMDPASSWORD",
      container,
      "/opt/mssql-tools18/bin/sqlcmd",
      "-S",
      "localhost",
      "-U",
      "sa",
      "-C",
      "-I",
      "-b",
      "-d",
      "FactoryTest",
      "-h",
      "-1",
      "-W",
      "-Q",
      "SET NOCOUNT ON; " + query,
    ],
    { encoding: "utf8" },
  ).trim();
}
const prefix = randomUUID().slice(0, 8);
let count = 0;
function client(token) {
  return async (path, body, status = 200) => {
    const response = await fetch(base + "/" + path, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    assert.equal(
      response.status,
      status,
      path + " " + json.message + " " + response.status,
    );
    count++;
    return json.data;
  };
}
const login = async (username) =>
  client((await client()("auth/login", { username, password })).token);
const admin = await login("superadmin");
const users = [];
for (const role of [
  "Storekeeper",
  "ProductionManager",
  "LabTech",
  "QualityManager",
]) {
  const username = role + prefix;
  await admin("auth/register", {
    username,
    fullName: "Test " + role,
    password,
    roleId: Number(sql("SELECT Id FROM Roles WHERE RoleName='" + role + "'")),
  });
  users.push(await login(username));
}
const [store, prod, lab, qc] = users;
const expiryDate = new Date(Date.now() + 86400000 * 45)
  .toISOString()
  .slice(0, 10);
const materialName = "Sugar " + prefix;
const raw = {
  materialName,
  supplierName: "Delta",
  quantity: 60,
  physicalState: "Powder",
  category: "Ingredient",
  unit: "kg",
  description: "Fine sugar",
  expiryDate,
};
const order = { ...raw, reason: "Restock", requestId: randomUUID() };
await client()("operations/lots", undefined, 401);
await prod("operations/purchases", order, 403);
const orderId = await store("operations/purchases", order);
assert.equal(await store("operations/purchases", order), orderId);
await store("store/add-material", { ...raw, orderId, quantity: 4 }, 409);
const receipt = { ...raw, orderId, requestId: randomUUID() };
const lot = await store("store/add-material", receipt);
assert.equal((await store("store/add-material", receipt)).id, lot.id);
await store("store/add-material", { ...raw, orderId }, 409);
const next = await store("store/add-material", raw);
const request = {
  quantity: 15,
  rawMaterialId: lot.id,
  reason: "Mixing",
  requestId: randomUUID(),
};
await prod("operations/requests", request, 400);
const inspect = (l, pass = true) =>
  lab("lab/submit-result", {
    inspectionType: "IncomingMaterial",
    rawMaterialId: l.id,
    isPassed: pass,
    resultDetails: "Lab check",
  });
await inspect(lot, false);
await inspect(lot);
await inspect(next);
const lots = await prod("operations/lots");
assert.ok(lots.find((l) => l.id === lot.id).previouslyFailed);
assert.equal(lots.find((l) => l.id === next.id).fifo, false);
await prod("operations/requests", { ...request, rawMaterialId: next.id }, 409);
const requestId = await prod("operations/requests", request);
assert.ok(
  (await prod("operations/orders")).every((o) => o.kind === "Production"),
);
const issue = {
  orderId: requestId,
  reason: "Line 1",
  quantityToIssue: 15,
  rawMaterialId: lot.id,
  requestId: randomUUID(),
};
await store("store/issue-material", { ...issue, reason: "" }, 400);
await store("store/issue-material", { ...issue, quantityToIssue: 3 }, 409);
const issued = await store("store/issue-material", issue);
assert.equal((await store("store/issue-material", issue)).currentQuantity, 45);
await store("store/issue-material", { ...issue, requestId: randomUUID() }, 409);
assert.equal(
  (await store("operations/orders")).find((o) => o.id === requestId).status,
  "Issued",
);
const productId = await prod("operations/products", {
  productName: "Lemon drink",
  sku: prefix,
});
const batch = await prod("production/start-batch", {
  requestId: randomUUID(),
  primaryIssueId: issued.issueId,
  additionalIssueIds: [],
  rawMaterialId: lot.id,
  issuedMaterialQty: 15,
  productId,
});
assert.equal(
  (await store("operations/output")).find((b) => b.id === batch.id)
    .currentState,
  "In_Production",
);
await prod("production/finish-batch", {
  batchId: batch.id,
  producedQty: 13,
  returnedMaterialQty: 1,
  expiryDate,
});
await lab("lab/submit-result", {
  inspectionType: "FinishedBatch",
  batchId: batch.id,
  isPassed: true,
  resultDetails: "Final QC",
});
await qc("manager/decision", { batchId: batch.id, approve: true });
const code = "P-" + prefix;
await store("bottling/batches/" + batch.id + "/pallets", {
  code,
  quantity: 13,
});
const buyer = {
  code: "C-" + prefix.toUpperCase(),
  name: "Retail",
  area: "Giza",
};
await store("operations/customers", buyer);
await store("operations/customers", buyer, 409);
await prod("operations/customers", undefined, 403);
const dispatch = {
  customerCode: buyer.code,
  clientName: buyer.name,
  unitPrice: 5,
  requestId: randomUUID(),
  truckPlates: "ABC",
  palletCodes: [code],
};
await store("bottling/dispatch", { ...dispatch, clientName: "Mismatch" }, 409);
await store("bottling/dispatch", dispatch);
await store("bottling/dispatch", dispatch);
assert.equal(
  (await qc("bottling/recall?lotCode=" + lot.lotCode)).batches[0].pallets[0]
    .area,
  "Giza",
);
assert.equal(
  (await prod("operations/output")).find((b) => b.id === batch.id).shipped,
  13,
);
const sale = {
  customerCode: buyer.code,
  unitPrice: 4.5,
  requestId: randomUUID(),
  quantity: 2,
  rawMaterialId: lot.id,
  description: "Retail sale",
};
await store("operations/sales", { ...sale, rawMaterialId: next.id }, 409);
assert.equal(
  await store("operations/sales", sale),
  await store("operations/sales", sale),
);
assert.deepEqual(
  (await store("operations/sales"))
    .filter((s) => s.customerCode === buyer.code)
    .map((s) => s.total)
    .sort(),
  [65, 9],
);
const waste = {
  rawMaterialId: lot.id,
  wastedQuantity: 1,
  requestId: randomUUID(),
  reason: "Damaged bag",
};
await store("store/record-waste", waste);
await store("store/record-waste", waste);
assert.equal(
  (await qc("bottling/recall?lotCode=" + lot.lotCode)).directSales[0].code,
  buyer.code,
);
const trace = await admin(
  "reports/traceability/by-number/" + batch.batchNumber,
);
assert.ok(
  trace.inputs[0].includes("Line 1") &&
    trace.shippingSummary.includes(buyer.code) &&
    trace.labResultsSummary[0].includes("Test LabTech"),
);
const detail = await qc("operations/lots/" + lot.id);
assert.equal(detail.tests[0].tester, "Test LabTech");
assert.equal(detail.issues[0].batchNumber, batch.batchNumber);
assert.equal(detail.waste[0].finalDecision, "Pending");
assert.equal(detail.sales.length, 1);
await qc("scrap/quality-decision", {
  scrapEntryId: detail.waste[0].id,
  decision: "Destroy",
});
const pending = await prod("operations/requests", {
  ...request,
  requestId: randomUUID(),
});
sql(
  "UPDATE RawMaterials SET ExpiryDate=CONVERT(date,SYSUTCDATETIME()), IsQCApproved=0 WHERE Id=" +
    lot.id,
);
const extension = {
  reason: "Storage deviation",
  correctiveAction: "Quality review documented",
  newExpiry: expiryDate,
};
await qc("operations/lots/" + lot.id + "/extend", extension, 400);
await inspect(lot);
await store("operations/lots/" + lot.id + "/extend", extension, 403);
await store("store/record-waste", { ...waste, requestId: randomUUID() }, 400);
await prod("operations/requests", { ...request, requestId: randomUUID() }, 400);
await store(
  "store/issue-material",
  { ...issue, orderId: pending, requestId: randomUUID() },
  400,
);
await store("operations/sales", { ...sale, requestId: randomUUID() }, 400);
assert.ok(!(await prod("operations/lots")).some((m) => m.id === lot.id));
await qc("operations/lots/" + lot.id + "/extend", extension);
assert.equal(
  (await qc("operations/lots/" + lot.id)).extensions[0].approver,
  "Test QualityManager",
);
assert.equal(
  (await prod("operations/lots")).find((m) => m.id === lot.id).currentQuantity,
  43,
);
await store("operations/orders/" + pending + "/close", {
  reason: "Rescheduled",
});
const parallel = await Promise.all(
  [1, 2].map(() =>
    store("operations/sales", {
      ...sale,
      requestId: randomUUID(),
      quantity: 1,
    }).catch((e) => {
      if (e.actual !== 409) throw e;
      return null;
    }),
  ),
);
assert.ok(parallel.some(Boolean));
assert.equal(
  (await store("operations/lots")).find((m) => m.id === lot.id).currentQuantity,
  43 - parallel.filter(Boolean).length,
);
// Exercise scheduling, scale-up, stock custody, interruptions and finished output.
const caps = await store("store/add-material", {
  ...raw,
  materialName: "Cap " + prefix,
  quantity: 200,
  unit: "pcs",
  category: "Packaging",
  physicalState: "Solid",
});
const formula = {
  productId,
  name: "Citrus " + prefix,
  output: 100,
  unit: "pcs",
  requestId: randomUUID(),
  items: [
    { lotId: next.id, quantity: 40, unitCost: 12 },
    { lotId: caps.id, quantity: 100, unitCost: 0.5 },
  ],
};
await lab("planning", undefined, 403);
await store("planning/recipes", formula, 403);
await prod(
  "planning/recipes",
  {
    ...formula,
    items: [formula.items[0], { ...formula.items[0], lotId: lot.id }],
  },
  400,
);
const recipe = await prod("planning/recipes", formula);
assert.equal(recipe.revision, 1);
assert.equal(
  (await prod("planning/recipes", { ...formula, requestId: randomUUID() }))
    .revision,
  2,
);
const schedule = {
  recipeId: recipe.id,
  date: new Date().toISOString().slice(0, 10),
  line: "Test " + prefix,
  shift: "Morning",
  target: 150,
  overhead: 50,
  requestId: randomUUID(),
};
const work = await prod("planning/orders", schedule);
await prod(
  "planning/orders",
  { ...schedule, requestId: randomUUID(), line: schedule.line.toLowerCase() },
  409,
);
const getWork = async () =>
  (await store("planning")).orders.find((o) => o.id === work.id);
const command = async (by, op, status = 200, reason = "Line check", version) =>
  by(
    "planning/orders/" + work.id + "/" + op,
    { version: version ?? (await getWork()).version, reason },
    status,
  );
const balance = async (id) =>
  (await store("operations/lots")).find((l) => l.id === id).currentQuantity;
const before = await balance(lot.id);
await command(prod, "stage", 403);
await command(store, "stage", 409);
assert.equal(await balance(lot.id), before);
await inspect(caps);
const token = (await getWork()).version;
await command(store, "stage");
await command(store, "stage", 409, "Duplicate", token);
assert.equal(await balance(lot.id), 0);
assert.equal(await balance(next.id), before);
assert.equal(await balance(caps.id), 50);
assert.equal((await getWork()).picks.length, 3);
const restricted = (await store("operations/lots/" + lot.id)).issues[0];
assert.ok(!(await prod("bottling/issues")).some((i) => i.id === restricted.id));
await prod(
  "production/start-batch",
  {
    productId,
    rawMaterialId: lot.id,
    primaryIssueId: restricted.id,
    additionalIssueIds: [],
    issuedMaterialQty: before,
    requestId: randomUUID(),
  },
  409,
);
await command(store, "reverse", 400, "");
await command(store, "reverse");
assert.equal(await balance(lot.id), before);
assert.equal(await balance(caps.id), 200);
assert.equal(
  (await store("operations/lots/" + lot.id)).issues[0].returned,
  before,
);
await command(store, "stage");
await command(store, "start", 403);
const run = await command(prod, "start");
const finish = {
  batchId: run.batchId,
  producedQty: 144,
  returnedMaterialQty: 0,
  expiryDate,
};
await command(prod, "pause");
await prod("production/finish-batch", finish, 409);
await command(prod, "resume");
await prod("production/finish-batch", { ...finish, producedQty: 144.1 }, 400);
await prod(
  "production/finish-batch",
  { ...finish, returnedMaterialQty: 1 },
  400,
);
assert.equal((await prod("production/finish-batch", finish)).scrapQty, 6);
const finished = await getWork();
assert.equal(finished.status, "Finished");
assert.ok(finished.stops[0].endedAt);
assert.equal(finished.produced, 144);
assert.equal(
  (await prod("operations/output")).find((b) => b.id === run.batchId).unit,
  "pcs",
);
await lab("lab/submit-result", {
  inspectionType: "FinishedBatch",
  batchId: run.batchId,
  isPassed: true,
  resultDetails: "QC",
});
await qc("manager/decision", { batchId: run.batchId, approve: true });
const packPath = "bottling/batches/" + run.batchId + "/pallets";
await store(packPath, { code: "W-" + prefix, quantity: 0.5 }, 400);
await store(packPath, { code: "W-" + prefix, quantity: 144 });
// Contain both a packaging input and an ingredient. Closing one must not release the other.
const openRecall = (materialId) => ({
  requestId: randomUUID(),
  materialId,
  reason: "Packaging review",
});
const firstRecall = openRecall(caps.id);
await store("recalls", firstRecall, 403);
await lab("recalls", undefined, 403);
const caseId = await qc("recalls", firstRecall);
assert.equal(await qc("recalls", firstRecall), caseId);
await qc("recalls", openRecall(caps.id), 409);
const secondId = await qc("recalls", openRecall(next.id));
const recalledRun = async () =>
  (await prod("operations/output")).find((b) => b.id === run.batchId);
assert.equal((await recalledRun()).recallCount, 2);
assert.ok(!(await prod("operations/lots")).some((m) => m.id === caps.id));
await store(
  "operations/sales",
  { ...sale, rawMaterialId: caps.id, requestId: randomUUID() },
  409,
);
await store(
  "store/issue-material",
  {
    rawMaterialId: caps.id,
    quantityToIssue: 1,
    reason: "Review",
    requestId: randomUUID(),
  },
  409,
);
await store(
  "bottling/dispatch",
  { ...dispatch, requestId: randomUUID(), palletCodes: ["W-" + prefix] },
  409,
);
const closeCase = (id, status = 200) =>
  qc("recalls/" + id + "/close", { note: "Inspection documented" }, status);
await closeCase(caseId);
assert.equal((await recalledRun()).recallCount, 1);
assert.ok((await recalledRun()).isHeld);
await closeCase(secondId);
assert.ok(!(await recalledRun()).isHeld);
await store("bottling/dispatch", {
  ...dispatch,
  requestId: randomUUID(),
  palletCodes: ["W-" + prefix],
});
assert.equal(
  (await store("operations/sales")).find(
    (s) =>
      s.reference === "W-" + prefix ||
      (s.quantity === 144 && s.customerCode === buyer.code),
  ).unit,
  "pcs",
);
const investigation = await qc("recalls", openRecall(lot.id));
const snapshot = (await qc("recalls")).find((c) => c.id === investigation);
assert.ok(
  snapshot.targets.some(
    (t) =>
      t.reference.includes("W-" + prefix.toUpperCase()) &&
      t.quantity === 144 &&
      t.unit === "pcs",
  ),
);
assert.ok(
  snapshot.targets.some(
    (t) => t.reference.includes("Sale #") && t.destination.includes(buyer.code),
  ),
);
await closeCase(investigation, 409);
await qc(
  "recalls/" + investigation + "/targets/" + snapshot.targets[0].id,
  { note: " " },
  400,
);
for (const t of snapshot.targets)
  await qc("recalls/" + investigation + "/targets/" + t.id, {
    note: "Destination reconciled",
  });
await closeCase(investigation);
await closeCase(investigation, 409);
assert.ok((await admin("recalls")).find((c) => c.id === investigation).closer);
const traced = await admin(
  "reports/traceability/by-number/" + finished.batchNumber,
);
assert.ok(traced.planSummary.includes("Citrus " + prefix + " v1"));
assert.equal(traced.inputs.length, 3);
const later = {
  ...schedule,
  requestId: randomUUID(),
  shift: "Night",
  target: 5,
};
const extra = await prod("planning/orders", later);
const update = async (op, status = 200) =>
  prod(
    "planning/orders/" + extra.id + "/" + op,
    {
      reason: "Rebook",
      version: (await prod("planning")).orders.find((w) => w.id === extra.id)
        .version,
    },
    status,
  );
await update("start", 409);
await update("cancel");
await prod("planning/orders", { ...later, requestId: randomUUID() });
console.log(
  "PASS",
  count,
  "HTTP responses across 5 roles, FIFO, sales, QC, trace, expiry, planning, staging, downtime and reconciliation",
);
