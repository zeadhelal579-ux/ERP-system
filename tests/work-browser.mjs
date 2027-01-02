// Drives one full workflow on the in-memory plant or an isolated local test API.
import { launch } from "./browser-engine.mjs";
import assert from "node:assert/strict";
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
    console.log(violations.map((v) => [v.id, v.nodes[0].target]));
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
  let lot = "CAPS-DEMO";
  if (connected) {
    await page.getByRole("searchbox").fill("Citrus granules");
    lot = await page.locator(".lot-row .font-mono").first().innerText();
  }
  await nav("My work");
  await page.getByText(/matching items/).waitFor();
  await check("queue");
  if (!connected) {
    await page.getByRole("searchbox").pressSequentially("WO-1");
    await page
      .getByRole("link")
      .filter({ hasText: "Stage materials" })
      .first()
      .click();
    await btn("Stage materials").waitFor();
    assert.equal(await page.locator("article").count(), 1);
    await page.getByText("Back to my work", { exact: false }).click();
    assert.equal(await page.getByRole("searchbox").inputValue(), "WO-1");
    await click("Clear filters");
    await page.getByLabel("Department").selectOption("Lab");
    await page
      .getByRole("link")
      .filter({ hasText: "Test finished batch" })
      .first()
      .click();
    await page.getByText("Source lots").first().waitFor();
    await check("journey");
    await page
      .getByRole("link", { name: "Inspections", exact: true })
      .first()
      .click();
    await page.getByLabel("Select lot").waitFor();
  }
  await nav("Lot recall");
  await fill("Material lot barcode", lot);
  await click("Trace lot");
  await click("Open recall");
  await fill("Recall reason", "Supplier review · verify delivery records");
  await submit("Open recall");
  await btn("Close recall").waitFor();
  assert.ok(await btn("Close recall").isDisabled());
  await nav("Inventory");
  await page.getByRole("searchbox").fill(lot);
  await page
    .locator(".lot-row")
    .getByText("Recalled", { exact: true })
    .first()
    .waitFor();
  assert.equal(await btn("Issue").count(), 0);
  await nav("My work");
  await page.getByRole("searchbox").fill(lot);
  await page
    .getByRole("link")
    .filter({ hasText: "Follow up recall" })
    .first()
    .click();
  await btn("Record follow-up").first().waitFor();
  await btn("Close recall").scrollIntoViewIfNeeded();
  await check("recall-case");
  let count = 0;
  while (await btn("Record follow-up").count()) {
    await btn("Record follow-up").first().click();
    await fill("Follow-up outcome", "Test delivery reviewed");
    await submit("Save follow-up");
    assert.ok(++count < 20);
  }
  assert.ok(count > 0);
  await click("Close recall");
  await fill("Release justification", "Test evidence verified");
  await submit("Close recall");
  await btn("Open recall").waitFor();
  if (!connected) {
    await btn("Release hold").waitFor();
    assert.equal(count, 3);
  }
  await page.getByText("All recall cases", { exact: false }).click();
  await page.getByRole("button", { name: /Closed ·/ }).click();
  await page.getByRole("button").filter({ hasText: lot }).first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    connected ? "connected" : "demo",
    width,
    "role queue → targeted record → recall → follow-up → independent release",
  );
} catch (e) {
  console.log(
    "Errors",
    errors,
    (await page.locator("body").innerText()).slice(-1050),
  );
  throw e;
} finally {
  await browser.close();
}
