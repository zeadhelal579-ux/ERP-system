// Small, bounded local read sample for the inventory, planning and dispatch workflows.
import { login } from "./isolated-client.mjs";
import assert from "node:assert/strict";
const read = await login("superadmin");
const timings = [];
for (let group = 0; group < 5; group++) {
  await Promise.all(
    [
      "operations/lots",
      "operations/output",
      "operations/orders",
      "planning",
    ].map(async (path) => {
      const start = performance.now();
      const rows = await read(path);
      assert.ok(
        path === "planning" ? Array.isArray(rows.orders) : Array.isArray(rows),
      );
      timings.push(Math.round(performance.now() - start));
    }),
  );
}
timings.sort((a, b) => a - b);
console.log(
  "PASS",
  timings.length,
  "loopback reads, 4 concurrent, median",
  timings[9],
  "ms, p95",
  timings[18],
  "ms",
);
