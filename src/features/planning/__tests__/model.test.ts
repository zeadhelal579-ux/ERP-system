// Reconcile the shortage preview, stock projection, and daily handover independently of the UI.
import { describe, it, expect } from 'vitest';
import { day, type Lot } from '../../operations/api';
import {
  scale,
  requirements,
  scheduleDemand,
  stoppedMinutes,
  shiftSummary,
  type Recipe,
  type Work,
} from '../model';
const item = {
  materialName: 'Sugar',
  unit: 'kg',
  category: 'Ingredient',
  physicalState: 'Powder' as const,
  quantity: 1,
  unitCost: 10,
};
const recipe: Recipe = {
  id: 1,
  name: 'Lemon',
  productName: 'Lemonade',
  productId: 2,
  output: 10,
  unit: 'pcs',
  revision: 1,
  items: [item],
};
const order: Work = {
  id: 5,
  recipeId: 1,
  date: day(),
  line: 'L1',
  shift: 'Morning',
  target: 10,
  overhead: 15,
  version: '1',
  status: 'Planned',
  picks: [],
  stops: [],
};
const lot: Lot = {
  ...item,
  id: 1,
  supplierName: 'Supplier',
  currentQuantity: 1.25,
  expiryDate: day(3),
  isQCApproved: true,
  fifo: true,
  description: null,
  expired: false,
  previouslyFailed: false,
  lastTest: null,
  receivedAt: null,
  receiver: null,
  receivedQuantity: 1.25,
};
describe('Recipe and schedule', () => {
  it('rounds up to whole pieces', () => expect(scale({ ...item, unit: 'pcs' }, 3, 4)).toBe(2));
  it('rounds up to the next hundredth', () => expect(scale(item, 3, 4)).toBe(1.34));
  it('keeps exact decimal proportions', () =>
    expect(scale({ ...item, quantity: 0.14 }, 7, 15)).toBe(0.3));
  it('splits picks in FIFO order', () =>
    expect(
      requirements(recipe, 20, day(), [{ ...lot, id: 2 }, lot])[0].picks.map((p) => [
        p.lot.id,
        p.quantity,
      ])
    ).toEqual([
      [1, 1.25],
      [2, 0.75],
    ]));
  it.each([
    { expiryDate: day(1) },
    { unit: 'L' },
    { isQCApproved: false },
    { category: 'Other' },
    { physicalState: 'Solid' as const },
  ])('excludes invalid lot %o', (delta) =>
    expect(requirements(recipe, 10, day(1), [{ ...lot, ...delta }])[0].missing).toBe(1)
  );
  it('allocates once across shifts and leaves stock untouched', () => {
    const evening = { ...order, id: 6, shift: 'Evening' };
    const result = scheduleDemand(
      { recipes: [recipe], orders: [evening, order, { ...order, status: 'Staged' }] },
      [lot]
    )[0];
    expect(result.orders).toEqual([5, 6]);
    expect(result.missing).toBe(0.75);
    expect(lot.currentQuantity).toBe(1.25);
  });
  it('uses UTC for SQL timestamps', () =>
    expect(
      stoppedMinutes(
        { ...order, stops: [{ startedAt: '2026-03-04T10:00:00', reason: 'Repair' }] },
        Date.parse('2026-03-04T10:05:00Z')
      )
    ).toBe(5));
  it('separates output units and excludes open targets from finished yield', () => {
    const result = shiftSummary(
      {
        recipes: [recipe, { ...recipe, id: 2, unit: 'L' }],
        orders: [
          order,
          { ...order, status: 'Finished', produced: 8 },
          { ...order, status: 'Cancelled' },
          { ...order, recipeId: 2 },
        ],
      },
      day(),
      'Morning'
    );
    expect(result.totals).toEqual([
      ['pcs', { target: 20, produced: 8, finishedTarget: 10 }],
      ['L', { target: 10, produced: 0, finishedTarget: 0 }],
    ]);
  });
});
