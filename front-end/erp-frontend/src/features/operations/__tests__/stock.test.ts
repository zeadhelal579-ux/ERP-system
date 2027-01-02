// Covers the client-side stock lock and search behavior at the UTC date boundary.
import { describe, expect, it } from 'vitest';
import { matches, day, status, usable, type Lot } from '../api';
const sugar: Lot = {
  id: 1,
  unit: 'kg',
  materialName: 'Cane sugar',
  supplierName: 'Supplier',
  expiryDate: day(3),
  category: 'Ingredient',
  physicalState: 'Powder',
  description: 'Extra fine',
  currentQuantity: 2.5,
  expired: false,
  isQCApproved: true,
  previouslyFailed: false,
  receivedAt: null,
  receiver: null,
  receivedQuantity: null,
  lastTest: null,
  fifo: true,
};
describe('Stock eligibility', () => {
  it('offers oldest approved stock', () => expect(usable(sugar)).toBe(true));
  it.each([
    { expired: true },
    { expiryDate: day() },
    { expiryDate: day(-1) },
    { currentQuantity: 0 },
    { isQCApproved: false },
    { fifo: false },
  ])('blocks movement %o', (delta) => expect(usable({ ...sugar, ...delta })).toBe(false));
  it('keeps prior rejection visible after a pass', () =>
    expect(status({ ...sugar, previouslyFailed: true })).toBe('Passed on retest'));
  it('distinguishes failed material from untested inventory', () =>
    expect(status({ ...sugar, isQCApproved: false, previouslyFailed: true })).toBe('Failed'));
  it('finds material descriptions independently of case', () =>
    expect(matches(' EXTRA Fine ', sugar.materialName, sugar.description)).toBe(true));
});
