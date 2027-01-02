// Verify custody transfer across the three demo roles and match the printed shift summary.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.ERP_CHROMIUM_PATH,
});
try {
  const page = await b.newPage({ viewport: { width: 1380, height: 900 } });
  page.setDefaultTimeout(5000);
  await page.goto("http://127.0.0.1:9322/?plant=small");
  const button = (name, root = page) =>
    root.getByRole("button", { name, exact: true });
  const open = async (role) => {
    await button(role).click();
    await page.getByRole("link", { name: "Planning", exact: true }).click();
  };
  const logout = () => button("Logout").click();
  const entry = page.getByRole("article").filter({ hasText: "LINE 01" });
  const confirm = async (label) => {
    await button(label, entry).click();
    await button(label, page.locator("dialog")).click();
    await page.locator("dialog").waitFor({ state: "detached" });
  };
  await open("Storekeeper");
  await confirm("Stage materials");
  assert.equal(await button("Start run").count(), 0);
  await logout();
  await open("Production Manager");
  assert.equal(await button("Return picks").count(), 0);
  await confirm("Start run");
  await entry.getByRole("link", { name: /Finish in production/ }).click();
  await button("Finish Batch").click();
  await page.getByLabel("Produced Quantity").fill("480");
  await page
    .getByLabel("Expiry Date")
    .fill(new Date(Date.now() + 855000000).toISOString().slice(0, 10));
  await button("Finish Batch", page.locator("form")).click();
  await page.locator("form").waitFor({ state: "detached" });
  await logout();
  await open("General Manager");
  assert.equal(await button("New recipe").count(), 0);
  await page.getByLabel("Order status").selectOption("Finished");
  await entry.getByText(/3.53 EGP/).waitFor();
  await entry.getByText(/96.0% yield/).waitFor();
  await button("Handover").click();
  await page.getByText("480 / 500 pcs", { exact: true }).waitFor();
  if (process.env.ERP_SCREEN_DIR)
    await page.screenshot({
      path: process.env.ERP_SCREEN_DIR + "/shift.png",
      fullPage: true,
    });
  const pdf = await page.pdf({ format: "A4" });
  assert.ok(pdf.length > 1000);
  await page.getByRole("link", { name: "Traceability" }).click();
  await page.getByLabel("Batch number").fill("WO-000001");
  await button("Search").click();
  await page.getByText(/Lemon 330 v1/).waitFor();
  console.log(
    "PASS role handoff, real sample yield and unit cost, printable report and trace",
  );
} finally {
  await b.close();
}
