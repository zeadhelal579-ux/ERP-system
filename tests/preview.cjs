// Run against a disposable loopback preview only. Install Playwright outside the app.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = "http://127.0.0.1:9322";
const login = base + "/";
const dest = /\/recall$/;
async function check(width) {
  const browser = await chromium.launch({
    executablePath: process.env.PREVIEW_CHROME,
  });
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === base
        ? route.continue()
        : route.abort(),
    );
    const click = (sel) => page.locator(sel).first().click();
    const button = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const verify = (text) =>
      page.getByText(text, { exact: false }).first().waitFor();
    await page.goto(login);
    assert.equal(await page.locator('input[type="password"]').count(), 0);
    await button("zead");
    await page.waitForURL(dest);
    await page.reload();
    await page.waitForURL(dest);
    await click("#apply");
    await verify("الشحن موقوف");
    await click("#hold");
    await click("#apply");
    await verify("تم الشحن · العميل التجريبي");
    await click("#reset");
    await verify("تمت إعادة الضبط");
    if (width < 1024) await button("Menu");
    await button("Logout");
    await page.waitForLoadState("networkidle");
    await button("Quality Manager");
    await page.waitForURL(dest);
    await page.reload();
    await page.waitForURL(dest);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    assert.deepEqual(errors, []);
    console.log("PASS", base, width);
  } finally {
    await browser.close();
  }
}
(async () => {
  for (const width of process.env.CHECK_LOCAL === "1" ? [390] : [390, 1366]) {
    await check(width);
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
