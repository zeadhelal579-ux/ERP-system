// Check the development API document and the client-facing route names on loopback.
import assert from "node:assert/strict";
const base = process.env.ERP_TEST_API;
assert.match(base ?? "", /^http:\/\/127\.0\.0\.1:\d+\/api\/v1$/);
const res = await fetch(new URL("/swagger/v1/swagger.json", base));
assert.equal(res.status, 200);
const spec = await res.json();
const paths = new Map(
  Object.entries(spec.paths).map(([key, v]) => [key.toLowerCase(), v]),
);
for (const command of [
  "stage",
  "reverse",
  "start",
  "cancel",
  "pause",
  "resume",
]) {
  const post = paths.get("/api/v1/planning/orders/{id}/" + command)?.post;
  assert.ok(post?.requestBody, command);
  assert.equal(post.parameters.filter((p) => p.in === "path").length, 1);
}
for (const path of [
  "auth/password",
  "employees/{id}/access",
  "recalls/{id}/close",
  "recalls/{id}/targets/{targetid}",
])
  assert.ok(paths.get("/api/v1/" + path)?.post, path);
for (const field of ["userId", "disabledWrites", "token", "role"])
  assert.ok(spec.components.schemas.LoginResponseDto?.properties[field], field);
console.log(
  "PASS",
  paths.size,
  "documented paths and six distinct planning transitions",
);
