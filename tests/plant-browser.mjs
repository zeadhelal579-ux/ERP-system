// Exercise large lists, responsive access management and live restricted sessions on loopback.
import { launch } from "./browser-engine.mjs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
const connected = process.env.ERP_CONNECTED_TEST === "1",
  engine = process.env.ERP_ENGINE || "chromium",
  width = Number(process.env.ERP_TEST_WIDTH || 1380);
const browser = await launch();
const context = await browser.newContext({ viewport: { width, height: 930 } });
const p = await context.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.status() + " " + r.url());
});
p.setDefaultTimeout(10000);
const button = (name, scope = p) =>
  scope.getByRole("button", { name, exact: true });
const click = async (name, scope) => button(name, scope).click();
const get = (name, scope = p) => scope.getByLabel(name, { exact: true });
const navigate = async (name) => {
  if (width < 1024) await click("Menu");
  await p.getByRole("link", { name, exact: true }).click();
  await p.locator("main h1").first().waitFor();
};
const check = async (id, audit = true) => {
  assert.equal(
    await p.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    ),
    false,
    id + " overflow",
  );
  if (process.env.ERP_SCREEN_DIR && !connected)
    await p.screenshot({
      path: process.env.ERP_SCREEN_DIR + "/" + id + "-" + width + ".png",
    });
  if (process.env.ERP_AXE && audit) {
    const results = await new AxeBuilder({ page: p }).analyze();
    assert.deepEqual(
      results.violations.map((v) => [
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]),
      [],
      id,
    );
  }
};
const password = process.env.Seed__SuperAdminPassword;
async function login(user) {
  await get("Username").fill(user);
  await get("Password").fill(password);
  await click("Sign In");
  await p.waitForURL("**/inventory");
}
try {
  await p.goto(connected ? "http://127.0.0.1:9323" : "http://127.0.0.1:9322/");
  if (connected) await login("superadmin");
  else {
    await button("System Administrator").waitFor();
    await check("plant-login");
    const start = Date.now();
    await click("System Administrator");
    await p.waitForURL("**/overview");
    const lines = p.getByRole("region", { name: "Production lines" });
    const cards = lines.getByRole("link");
    await cards.nth(11).waitFor();
    assert.equal(await cards.count(), 12);
    assert.match(await p.title(), /Qatra/i);
    await p.mouse.move(0, 0);
    await check("qatra-overview");
    const date = get("Production date");
    const previous = new Date((await date.inputValue()) + "T00:00:00Z");
    previous.setUTCDate(previous.getUTCDate() - 1);
    await date.fill(previous.toISOString().slice(0, 10));
    await cards.filter({ hasText: "WO-12556" }).waitFor();
    await click("Today", lines);
    await click("Evening", lines);
    assert.equal(await cards.filter({ hasText: "Staged" }).count(), 12);
    await click("Night", lines);
    assert.equal(await cards.filter({ hasText: "Planned" }).count(), 12);
    await click("Morning", lines);
    const paused = cards.filter({ hasText: "FILL 03" });
    assert.match(await paused.innerText(), /Paused/i);
    await paused.click();
    await p.locator("article").filter({ hasText: "WO-12594" }).waitFor();
    assert.equal(await p.locator("article").count(), 1);
    await click("Reset filters");
    await get("Order line").selectOption("FILL 03");
    await get("Order shift").selectOption("Morning");
    await get("Order status").selectOption("Paused");
    assert.equal(await p.locator("article").count(), 1);
    await navigate("Overview");
    await p.getByRole("link", { name: /Batches on hold/ }).click();
    await p.locator("article").first().waitFor();
    assert.equal(await get("Batch stage").inputValue(), "Held");
    await get("Batch line").selectOption("FILL 03");
    await get("Batch stage").selectOption("QC_Failed");
    await p
      .locator("article")
      .filter({ hasText: "Lab Failed" })
      .first()
      .waitFor();
    assert.equal(
      await p.locator("article").filter({ hasNotText: "FILL 03" }).count(),
      0,
    );
    await check("qatra-production", false);
    await navigate("Overview");
    await p.getByRole("link", { name: /Lots awaiting inspection/ }).click();
    await p.getByRole("checkbox", { name: "Awaiting lab or failed" }).waitFor();
    assert.ok(
      await p
        .getByRole("checkbox", { name: "Awaiting lab or failed" })
        .isChecked(),
    );
    await navigate("Overview");
    await p.getByRole("link", { name: /Supplier orders/ }).click();
    await p
      .locator('button[aria-pressed="true"]')
      .filter({ hasText: "Supplier orders" })
      .waitFor();
    assert.equal(await button("Open").getAttribute("aria-pressed"), "true");
    await click("Raw materials");
    await p.getByText(/3060 lots/).waitFor();
    console.log(
      engine,
      width,
      "ms through line, planning and queue checks",
      Date.now() - start,
    );
    await p.getByRole("searchbox").fill("RM-1000");
    await p.locator(".lot-row").getByText("RM-1000", { exact: true }).waitFor();
    await navigate("Sales & customers");
    await button("Show more records").waitFor();
    assert.equal(await p.locator("article").count(), 30);
    await click("Show more records");
    assert.equal(await p.locator("article").count(), 60);
    await p.getByRole("searchbox").fill("BR-1000");
    await p.locator("article").first().waitFor();
    await check("plant-sales", false);
    await navigate("Planning");
    await get("Order status").selectOption("All");
    await p.getByRole("searchbox").first().fill("WO-10001");
    await p
      .locator("article")
      .filter({ hasText: "WO-10001" })
      .first()
      .waitFor();
    await check("plant-plan", false);
    await navigate("My work");
    await p.getByText(/matching items/).waitFor();
    await check("plant-work", false);
  }
  await navigate("Employee access");
  await button("Add employee").waitFor();
  await p.getByText("Your account", { exact: true }).waitFor();
  await check("access");
  await click("Add employee");
  const dialog = p.locator("dialog[open]"),
    username = "worker" + randomUUID().slice(0, 8);
  await get("Full name", dialog).fill("Sample Operator");
  await get("Username", dialog).fill(username);
  if (connected) await dialog.locator("input[type=password]").fill(password);
  await get("Customers & material sales", dialog).uncheck();
  await check("access-add");
  await click("Create employee", dialog);
  await dialog.waitFor({ state: "detached" });
  await p.getByRole("searchbox").fill(username);
  await p.getByText("@" + username, { exact: true }).waitFor();
  await click("Edit access");
  await click("Make read only", dialog);
  await get("Reason for change", dialog).fill("Training observation shift");
  await click("Save access", dialog);
  await dialog.waitFor({ state: "detached" });
  await p.locator("summary").filter({ hasText: "Access history" }).click();
  await p
    .locator("details article")
    .filter({ hasText: username })
    .filter({ hasText: "Training observation shift" })
    .first()
    .waitFor();
  if (!connected) {
    await click("Try role");
    await p.waitForURL("**/inventory");
    await p.locator(".lot-row").first().waitFor();
    for (const name of ["Issue", "Sell", "Scrap", "Receive Material"])
      assert.equal(await button(name).count(), 0);
    assert.equal(await p.locator('nav a[href="/employees"]').count(), 0);
  } else {
    if (width < 1024) await click("Menu");
    await click("Logout");
    await login(username);
    await p.locator(".lot-row").first().waitFor();
    for (const name of [
      "Order supplies",
      "Receive Material",
      "Issue",
      "Sell",
      "Scrap",
    ])
      assert.equal(await button(name).count(), 0);
    assert.equal(await p.locator('nav a[href="/employees"]').count(), 0);
    await navigate("Sales & customers");
    assert.equal(await button("Add customer").count(), 0);
    await navigate("Pallets & dispatch");
    assert.equal(await p.locator("main form").count(), 0);
    const route = "**/api/v1/operations/lots";
    await p.route(route, (r) => r.abort());
    await navigate("Inventory");
    await button("Retry").first().waitFor();
    await p.unroute(route);
    await click("Retry");
    await button("Retry").waitFor({ state: "detached" });
    await p.locator(".lot-row").first().waitFor();
    if (width < 1024) await click("Menu");
    await click("Change password");
    const next = randomUUID();
    await get("Current password").fill(password);
    await get("New password").fill(next);
    await get("Confirm password").fill(next);
    await click("Save and sign out");
    await get("Username").fill(username);
    await get("Password").fill(next);
    await click("Sign In");
    await p.waitForURL("**/inventory");
    await p.locator(".lot-row").first().waitFor();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    engine,
    width,
    connected
      ? "connected restricted role and retry"
      : "large factory and training directory",
  );
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(-700), errors);
  throw e;
} finally {
  await browser.close();
}
