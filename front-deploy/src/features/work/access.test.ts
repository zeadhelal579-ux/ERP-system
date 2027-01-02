// Keep departmental permissions and handoff priorities consistent across the clients.
import { describe, expect, it } from 'vitest';
import { allowed, scopes, type Scope } from '@/hooks/access';
import type { UserRole } from '@/lib/types/api';
import type { Output } from '../operations/api';
import { nextStep } from './nextStep';
describe('employee access', () => {
  for (const role of Object.keys(scopes) as UserRole[]) {
    it('restricts only the assigned role for ' + role, () => {
      for (const scope of Object.values(scopes).flat() as Scope[]) {
        expect(allowed({ role }, scope)).toBe(
          role === 'SuperAdmin' || scopes[role].includes(scope)
        );
        expect(allowed({ role, disabledWrites: [scope] }, scope)).toBe(role === 'SuperAdmin');
        expect(allowed(null, scope)).toBe(false);
      }
    });
  }
  it('separates stock from sales and dispatch', () => {
    const user = { role: 'Storekeeper' as const, disabledWrites: ['sales'] };
    expect(allowed(user, 'stock')).toBe(true);
    expect(allowed(user, 'sales')).toBe(false);
    expect(allowed(user, 'dispatch')).toBe(true);
    expect(allowed(user, 'release')).toBe(false);
  });
});
describe('handoff priority', () => {
  const batch = { currentState: 'Ready_For_Shipping', producedQty: 200, packed: 0 } as Output;
  it('stops packing on recall', () =>
    expect(nextStep({ ...batch, isHeld: true, recallCount: 1, recallLots: ['X'] })).toEqual([
      'Quality',
      'Source recall · X',
    ]));
  it('keeps delivery evidence after a hold', () =>
    expect(nextStep({ ...batch, currentState: 'Shipped', isHeld: true })[0]).toBe('Shipping'));
  it('distinguishes complete packing from work remaining', () => {
    expect(nextStep(batch)[1]).toMatch(/Pack remaining/);
    expect(nextStep({ ...batch, packed: 200 })[1]).toMatch(/Dispatch/);
  });
  it('redirects expired output to quality', () =>
    expect(nextStep({ ...batch, expiryDate: '2001-01-01' })[0]).toBe('Quality'));
  it('routes failed results to a quality decision', () =>
    expect(nextStep({ ...batch, currentState: 'QC_Failed' })[1]).toMatch(/rejection/));
});
