// Verifies that a lab pass alone cannot unlock an expired lot in the demo.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ executablePath: process.env.ERP_CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(5500);
const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).click();
const nav = (name) => page.locator('nav').getByRole('link', { name, exact: true }).click();
try {
  await page.goto('http://127.0.0.1:9322/?plant=small');
  await click('Lab Technician');
  await page.locator('.group-choice').filter({ hasText: 'Fine sugar' }).click();
  assert.equal(await page.locator('select option').count(), 6);
  await page.locator('select').selectOption('11');
  await page.getByText('Passed on retest', { exact: true }).waitFor();
  await click('Expiry review');
  await click('Retest lot');
  await page.getByLabel('Result Details').fill('Quality reinspection');
  await click('Submit Result');
  await page.getByText(/Retest passed/).waitFor();
  assert.equal(await page.getByText('Extend expiry', { exact: true }).count(), 0);
  await click('Logout');
  await click('Storekeeper');
  await page.locator('.metrics button').filter({ hasText: 'Expired' }).click();
  const row = page.locator('.lot-row').filter({ hasText: 'LOT-DEMO-017' });
  await row.waitFor();
  assert.equal(await row.getByRole('button', { name: /Sell|Issue|Scrap/ }).count(), 0);
  await click('Logout');
  await click('Quality Manager');
  await nav('Lab / QC');
  await click('Expiry review');
  await click('Extend expiry');
  await page.getByLabel('Cause of expiry / deviation').fill('Quality deviation record');
  await page.getByLabel('Corrective action and QC evidence').fill('Recorded inspection and authorization');
  await page
    .getByLabel('New expiry date')
    .fill(new Date(Date.now() + 86400000 * 20).toISOString().slice(0, 10));
  await click('Extend expiry', page.getByRole('dialog'));
  await page.getByText('No lots in this view.').waitFor();
  await click('Material lots');
  await page.getByRole('searchbox').fill('LOT-DEMO-017');
  await page.getByText(/Extended by Quality Manager/).waitFor();
  console.log('PASS sugar lots, retest, locked movements, role switch and signed extension');
} finally {
  await browser.close();
}
