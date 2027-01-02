// Keep sales totals precise when branches have mixed units and unpriced deliveries.
import { render, screen } from '@testing-library/react';
import { it, expect } from 'vitest';
import { LedgerSummary } from './LedgerSummary';
import type { Sale } from './api';
function sale(unit: string, quantity: number, total: number | null): Sale {
  return { unit, quantity, total, date: '2027-01-01T10:00:00Z', item: 'Sample' } as Sale;
}
it('adds cents and leaves unpriced quantities visible', () => {
  render(<LedgerSummary lines={[sale('kg', 2, 0.1), sale('kg', 4, 0.2), sale('kg', 1, null)]} />);
  expect(screen.getByText('0.30')).toBeInTheDocument();
  expect(screen.getByText('7 kg')).toBeInTheDocument();
  expect(screen.getByText(/1 unpriced/)).toBeInTheDocument();
});
it('does not combine unlike units', () => {
  render(<LedgerSummary lines={[sale('L', 1.5, 10), sale('pcs', 400, 2000)]} />);
  for (const label of ['1.5 L', '400 pcs', '2,010.00'])
    expect(screen.getByText(label)).toBeInTheDocument();
});
it('renders an empty period without a fabricated date', () => {
  render(<LedgerSummary lines={[]} />);
  expect(screen.getByText('0.00')).toBeInTheDocument();
  expect(screen.getByText('—')).toBeInTheDocument();
});
