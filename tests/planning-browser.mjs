// Drives one full workflow on the in-memory plant or an isolated local test API.
import { launch } from "./browser-engine.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
const connected = process.env.ERP_CONNECTED_TEST === "1";
const url = connected ? "http://127.0.0.1:9323" : "http://127.0.0.1:9322/?plant=small";
const width = Number(process.env.ERP_TEST_WIDTH || 1380);
const browser = await launch();
const context = await browser.newContext({ viewport: { width, height: 900 } });
const page = await context.newPage();
const errors = [];
page.setDefaultTimeout(6500);
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.status() + " " + r.url());
});
const name = "Citrus " + randomUUID().slice(0, 6);
const code = "C-" + name.slice(-6).toUpperCase();
const expiry = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
const btn = (name, scope = page) =>
  scope.getByRole("button", { name, exact: true });
const click = async (name, scope) => btn(name, scope).click();
const fill = async (text, value, scope = page) =>
  scope.getByLabel(text, { exact: true }).fill(value);
const dialog = page.locator("dialog[open]");
const submit = async (label) => {
  await click(label, dialog);
  await dialog.waitFor({ state: "detached" });
};
const check = async (id) => {
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    id,
  );
  if (process.env.ERP_SCREEN_DIR)
    await page.screenshot({
      path: process.env.ERP_SCREEN_DIR + "/" + id + "-" + width + ".png",
    });
  if (process.env.ERP_AXE) {
    const { violations } = await new AxeBuilder({ page }).analyze();
    assert.deepEqual(
      violations.map((v) => v.id),
      [],
      id,
    );
    console.log(
      id,
      violations.map((v) => [v.id, v.nodes[0].target, v.nodes.length]),
    );
  }
};
const nav = async (name) => {
  if (width < 1024) await click("Menu");
  await page.getByRole("link", { name, exact: true }).click();
  await page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
};
try {
  await page.goto(url);
  if (connected) {
    await fill("Username", "superadmin");
    await fill("Password", process.env.Seed__SuperAdminPassword);
    await click("Sign In");
  } else {
    await click("System Administrator");
    await nav("Inventory");
  }
  await nav("Planning");
  await btn("New recipe").waitFor();
  if (!connected)
    await page
      .getByText("Standard estimate")
      .first()
      .waitFor()
      .catch(() => {});
  await check("planning");
  if (!connected) {
    await click("Material needs");
    const shortage = page
      .getByRole("article")
      .filter({ hasText: "PET bottle caps" });
    await click("Order supplies", shortage);
    assert.equal(
      await dialog.getByLabel("Material name").inputValue(),
      "PET bottle caps",
    );
    assert.ok(
      Number(await dialog.getByLabel("Quantity (pcs)").inputValue()) > 0,
    );
    await fill("Supplier", "Delta Packaging");
    await submit("Order supplies");
    await shortage.getByText(/on supplier orders/).waitFor();
    await check("demand");
  }
  await click("New recipe");
  await dialog
    .getByRole("combobox", { name: "Product", exact: true })
    .selectOption({ index: 1 });
  await fill("Recipe name", name);
  const pick = async (n, matcher, qty, cost) => {
    const list = dialog.locator("fieldset select").nth(n - 1);
    const available = list.locator("option").filter({ hasText: matcher });
    await available.first().waitFor({ state: "attached" });
    // Repeated suites consume older test stock. Pick the newest seeded material.
    const values = await available.evaluateAll((options) =>
      options.map((o) => Number(o.value)),
    );
    await list.selectOption(
      String(connected ? Math.max(...values) : values[0]),
    );
    await fill("Input quantity " + n, qty);
    await fill("Input cost " + n, cost);
  };
  await pick(1, connected ? /Sugar/ : /Fine sugar/, "2", "12");
  await click("Add material", dialog);
  await pick(2, connected ? /Cap / : /PET bottle caps/, "100", "1");
  await check("recipe");
  await submit("Publish recipe");
  const row = page.getByRole("article").filter({ hasText: name });
  await click("Schedule", row);
  await fill("Production line", code);
  await fill("Target (pcs)", "10");
  await fill("Overhead (EGP)", "3");
  await dialog.getByText(/15.40 EGP/).waitFor();
  await check("schedule");
  await submit("Schedule order");
  for (const [label, field] of [
    ["Stage materials"],
    ["Return picks", "Reason"],
    ["Stage materials"],
    ["Start run"],
    ["Pause line", "Reason"],
    ["Resume line", "Resolution"],
  ]) {
    await click(label, row);
    if (field) await fill(field, "Shift handover", dialog);
    await submit(label);
  }
  await row.getByRole("link", { name: "Finish in production" }).click();
  await click("Finish Batch");
  await fill("Produced Quantity", "9");
  assert.equal(await page.getByLabel("Returned Quantity").inputValue(), "0");
  await fill("Expiry Date", expiry);
  await click("Finish Batch", page.locator("form"));
  await page.locator("form").waitFor({ state: "detached" });
  await nav("Planning");
  await page.getByLabel("Order status").selectOption("Finished");
  await row.getByText(/90.0% yield/).waitFor();
  await row.getByText(/1.71 EGP/).waitFor();
  await row.locator("summary").click();
  await row
    .getByText(/Shift handover/)
    .first()
    .waitFor();
  await check("yield");
  await click("Handover");
  await page
    .getByRole("article")
    .filter({ hasText: name })
    .getByText(/Shift handover/)
    .first()
    .waitFor();
  await check("handover");
  await page.emulateMedia({ media: "print" });
  assert.ok(await page.locator(".handover").isVisible());
  assert.ok(await page.locator(".rail").isHidden());
  if (browser.browserType().name() === "chromium")
    assert.ok((await page.pdf({ format: "A4" })).length > 1000);
  await page.emulateMedia({ media: "screen" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    connected ? "connected" : "demo",
    width,
    "recipe → schedule → stage → reverse → restart → downtime → yield",
  );
} catch (e) {
  console.log(
    "Errors",
    errors,
    (await page.locator("body").innerText()).slice(-1100),
  );
  throw e;
} finally {
  await browser.close();
}
