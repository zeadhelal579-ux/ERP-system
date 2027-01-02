// Exercises an isolated freshly migrated SQL Server through the real HTTP roles.
import assert from "node:assert/strict";

const { ERP_TEST_API: base, Seed__SuperAdminPassword: password } = process.env;
assert.match(base || "", /^http:\/\/127\.0\.0\.1:\d+\/api\/v1$/);
assert.ok(password);
let count = 0;
export function client(token) {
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
export const login = async (username) =>
  client((await client()("auth/login", { username, password })).token);
export const checks = () => count;
export { base, password };
