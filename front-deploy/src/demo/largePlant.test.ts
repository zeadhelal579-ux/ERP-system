// Reconcile every generated receipt, recipe pick, pallet and sales destination.
import { expect, it, vi } from 'vitest';
import type { Lot, Sale, Customer, Order } from '@/features/operations/api';
import { records, output, journal } from './factory';
import { pallets, shipments, products, batches } from './fixtures';
import { board } from './planning';
vi.mock('./scenario', () => ({ largePlant: true }));
const read = <T>(key: string) => records('/operations/' + key, 'SuperAdmin') as T[];
const lots = read<Lot>('lots'),
  sales = read<Sale>('sales'),
  buyers = read<Customer>('customers'),
  orders = read<Order>('orders');
const runs = output(),
  plan = board();
it('generates unique keys at factory scale', () => {
  for (const collection of [lots, runs, pallets, plan.orders, orders])
    expect(new Set(collection.map((x) => x.id)).size).toBe(collection.length);
  expect(lots.length).toBe(3060);
  expect(orders.length).toBe(3312);
  expect(orders.filter((o) => o.kind === 'Production')).toHaveLength(72);
  expect(runs.length).toBe(2655);
  expect(sales.length).toBeGreaterThan(2000);
  expect(new Set(buyers.map((x) => x.code)).size).toBe(363);
  console.log({
    lots: lots.length,
    runs: runs.length,
    products: products.length,
    sales: sales.length,
    pallets: pallets.length,
    shipments: shipments.length,
    customers: buyers.length,
    orders: orders.length,
    workOrders: plan.orders.length,
    recipes: plan.recipes.length,
  });
});
it('reconciles quantities without negative balances', () => {
  for (const l of lots.filter((l) => l.id >= 1000)) {
    const log = journal(l.id);
    expect(l.currentQuantity).toBeGreaterThanOrEqual(0);
    expect(
      l.currentQuantity +
        log.issues.reduce((n, i) => n + i.quantity - i.returned, 0) +
        log.waste.reduce((n, w) => n + w.quantity, 0) +
        log.sales.reduce((n, s) => n + s.quantity, 0)
    ).toBe(l.receivedQuantity);
    if (log.issues.length || log.sales.length) expect(l.isQCApproved).toBe(true);
  }
});
it('joins each run to a recipe, all three sources, and its finished inspections', () => {
  for (const run of runs.filter((r) => r.id >= 10000)) {
    expect(run.plan?.id).toBe(run.id);
    expect(run.inputs.length).toBe(3);
    expect(run.packed).toBeLessThanOrEqual(run.producedQty);
    if (run.currentState === 'Shipped') {
      expect(run.tests[0].isPassed).toBe(true);
      expect(run.shipped).toBe(run.producedQty);
    }
  }
});
it('preserves sales values, branch and batch references', () => {
  const references = new Set([...lots.map((l) => l.lotCode), ...batches.map((b) => b.batchNumber)]);
  for (const sale of sales) {
    expect(references.has(sale.reference)).toBe(true);
    expect(sale.quantity * sale.unitPrice!).toEqual(sale.total);
    expect(buyers.some((b) => b.code === sale.customerCode && b.area === sale.area)).toBe(true);
    if (sale.kind === 'Pallet')
      expect(pallets.find((p) => p.id === sale.id)?.customerCode).toBe(sale.customerCode);
  }
});
it('covers three shifts, eight post-production stages and a single active job per line', () => {
  const keys = plan.orders.map((w) => [w.date, w.shift, w.line].join('/'));
  expect(new Set(keys).size).toBe(keys.length);
  const lines = new Set(plan.orders.map((w) => w.line));
  expect(lines.size).toBe(12);
  for (const line of lines) {
    const jobs = plan.orders.filter((w) => w.line === line);
    const history = jobs.filter((w) => w.status === 'Finished');
    expect(new Set(history.map((w) => w.currentState)).size).toBe(8);
    expect(new Set(history.map((w) => w.recipeId)).size).toBe(72);
    for (const shift of ['Morning', 'Evening', 'Night'])
      expect(history.filter((w) => w.shift === shift).length).toBeGreaterThanOrEqual(72);
    expect(jobs.filter((w) => ['Running', 'Paused'].includes(w.status)).length).toBeLessThanOrEqual(
      1
    );
    for (const status of ['Staged', 'Planned', 'Cancelled'])
      expect(jobs.some((w) => w.status === status)).toBe(true);
    const ready = runs.filter(
      (r) => r.plan?.line === line && r.currentState === 'Ready_For_Shipping'
    );
    expect(ready.some((r) => r.isHeld)).toBe(true);
    expect(ready.some((r) => r.packed === 0)).toBe(true);
    expect(ready.some((r) => r.packed > 0 && r.packed < r.producedQty)).toBe(true);
    expect(ready.some((r) => r.shipped > 0 && r.shipped < r.producedQty)).toBe(true);
  }
});
it('keeps issued lots, reinspection and deliveries in chronological order', () => {
  const receipts = new Set(lots.map((l) => l.lotCode));
  const work = new Map(plan.orders.map((w) => [w.id, w]));
  const byBatch = new Map(batches.map((b) => [b.id, b]));
  for (const l of lots.filter((l) => l.id >= 1000)) {
    const log = journal(l.id);
    for (const issue of log.issues) {
      expect(l.receivedAt! <= issue.issuedAt && issue.issuedAt.slice(0, 10) < l.expiryDate).toBe(
        true
      );
      expect(log.tests.some((t) => t.isPassed && t.testedAt <= issue.issuedAt)).toBe(true);
    }
    for (const e of log.extensions)
      expect(
        log.tests.some(
          (t) =>
            t.id === e.labResultId &&
            t.testedAt.slice(0, 10) >= e.previousExpiry &&
            t.testedAt <= e.approvedAt &&
            t.isPassed
        )
      ).toBe(true);
  }
  for (const run of runs.filter((r) => r.plan)) {
    const order = work.get(run.id)!;
    expect(order.picks.every((p) => receipts.has(p.lotCode))).toBe(true);
    if (order.status === 'Finished') {
      expect(run.producedQty + run.scrapQty).toBe(run.targetQty);
      expect(run.tests.every((t) => t.testedAt >= order.finishedAt!)).toBe(true);
    }
    if (run.isReworked && run.currentState === 'Shipped')
      expect(run.tests.map((t) => t.isPassed)).toEqual([true, false]);
  }
  for (const p of pallets.filter((p) => p.batchId >= 10000 && p.shippedAt)) {
    expect(
      p.shippedAt! >= work.get(p.batchId)!.finishedAt! &&
        p.shippedAt!.slice(0, 10) < byBatch.get(p.batchId)!.expiryDate!
    ).toBe(true);
  }
});
it('includes open and resolved recalls with traceable downstream deliveries', () => {
  const cases = records(
    '/recalls',
    'QualityManager'
  ) as import('@/features/bottling/useCases').Incident[];
  expect(cases.some((c) => c.closedAt && c.targets.every((t) => t.reviewedAt))).toBe(true);
  for (const c of cases.filter((x) => !x.closedAt)) {
    expect(c.targets.some((t) => !t.reviewedAt)).toBe(true);
    expect(c.batches.length).toBe(3);
    expect(runs.filter((r) => r.recallLots?.includes(c.lotCode) && r.isHeld)).toHaveLength(3);
  }
});
