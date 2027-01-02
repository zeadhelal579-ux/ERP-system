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
const result = async () => {
  await page
    .locator("form textarea")
    .first()
    .fill("Verified against test specification");
  await page.locator("form button[type=submit]").click();
  await page.locator("form textarea").first().waitFor({ state: "detached" });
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
  await click("Order supplies");
  await fill("Material name", name);
  await fill("Supplier", "Delta Farm");
  await fill("Quantity (kg)", "80");
  await fill("Reason", "Production plan");
  await submit("Order supplies");
  await click(
    "Receive order",
    page.getByRole("article").filter({ hasText: name }),
  );
  await fill("Material description", "Citrus granules");
  await fill("Expiry date", expiry);
  await submit("Receive Material");
  await click("Raw materials");
  await page.locator(".lot-row").first().waitFor();
  await check("stock");
  await nav("Lab / QC");
  await page.getByRole("searchbox").fill(name);
  await click("Submit Result");
  await result();
  await page.getByText("Verified against test specification").waitFor();
  await check("lab");
  await nav("Production");
  await click("Materials & requests");
  await page.getByRole("searchbox").fill(name);
  await click("Request material");
  await fill("Quantity (kg)", "30");
  await fill("Reason", "Run 1");
  await submit("Request material");
  await nav("Inventory");
  await click("Production requests");
  await click(
    "Issue request",
    page.getByRole("article").filter({ hasText: name }),
  );
  await submit("Issue");
  await nav("Production");
  await click("Add product");
  await fill("Product name", name + " drink");
  await fill("SKU", code);
  await submit("Add product");
  await click("Start New Batch");
  await page
    .getByLabel("Product", { exact: true })
    .selectOption({ label: name + " drink" });
  const issue = page.getByLabel("Primary material issue");
  await issue
    .locator("option")
    .filter({ hasText: name })
    .waitFor({ state: "attached" });
  await issue.selectOption(
    await issue
      .locator("option")
      .filter({ hasText: name })
      .getAttribute("value"),
  );
  await click("Start batch");
  await click(
    "Finish Batch",
    page.getByRole("article").filter({ hasText: name }),
  );
  await fill("Produced Quantity", "28");
  await fill("Returned Quantity", "1");
  await fill("Expiry Date", expiry);
  await click("Finish Batch", page.locator("form"));
  await page.locator("form").waitFor({ state: "detached" });
  await check("production");
  await nav("Lab / QC");
  await click("Finished batches");
  const run = page.getByRole("article").filter({ hasText: name });
  const batch = (await run.locator("small").first().innerText()).split(
    " · ",
  )[0];
  await click("Submit Result", run);
  await result();
  await nav("Approvals");
  await click("Approve", page.locator("tr").filter({ hasText: batch }));
  await click("Confirm Approve");
  await btn("Confirm Approve").waitFor({ state: "detached" });
  await nav("Sales & customers");
  await click("Add customer");
  await fill("Branch code", code);
  await fill("Customer name", name + " retail");
  await fill("Area / branch", "Giza");
  await submit("Add customer");
  await click("Sell materials");
  await page.getByRole("searchbox").fill(name);
  await click("Sell material");
  await fill("Quantity (kg)", "3");
  await fill("Customer code, name or area", code);
  await fill("Price per kg (EGP)", "5");
  await submit("Sell material");
  await nav("Pallets & dispatch");
  const released = page.getByLabel("Released batch");
  await released.selectOption({ label: batch });
  await fill("New pallet barcode", code + "-P");
  await fill("Pallet quantity", "28");
  await click("Record pallet");
  await page.getByText("Pallet " + code + "-P recorded.").waitFor();
  await fill("Customer code, name or area", name + " retail");
  await fill("Unit price (EGP)", "10");
  await fill("Truck plate", "T-009");
  await fill("Scan pallet", code + "-P");
  await click("Add pallet");
  await click("Dispatch 1 pallet(s)");
  await page.getByText("1 pallet(s) dispatched.").waitFor();
  await nav("Sales & customers");
  await page.getByRole("searchbox").fill(code);
  await page.getByText("EGP 280.00", { exact: true }).waitFor();
  await page.getByText("EGP 15.00", { exact: true }).waitFor();
  await page
    .getByRole("button")
    .filter({ hasText: code + " · " })
    .first()
    .click();
  await page.getByText("295.00", { exact: true }).waitFor();
  await check("ledger");
  await page.locator("summary").filter({ hasText: "Date range" }).click();
  await fill("Through (UTC)", "2001-01-01");
  assert.equal(await page.locator("article").count(), 0);
  await fill("Through (UTC)", "");
  await click("All branches");
  await page.getByRole("searchbox").fill(code);
  await page.getByRole("link", { name: /View production batch/ }).click();
  await page.getByText("Source lots").first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    connected ? "connected" : "demo",
    width,
    "purchase → QC → request → issue → production → release → raw sale → pallet sale",
  );
} catch (e) {
  console.log(
    "Errors",
    errors,
    (await page.locator("body").innerText()).slice(-700),
  );
  throw e;
} finally {
  await browser.close();
}
