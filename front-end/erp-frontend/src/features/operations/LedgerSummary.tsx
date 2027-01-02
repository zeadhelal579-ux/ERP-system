// Reconcile priced sales and quantities by stock unit for the selected branch and period.
import type { Sale } from './api';

export function LedgerSummary({ lines }: { lines: Sale[] }) {
  const units = new Map<string, number>();
  let total = 0,
    unpriced = 0;
  for (const sale of lines) {
    units.set(sale.unit, (units.get(sale.unit) ?? 0) + sale.quantity);
    if (sale.total === null) unpriced++;
    else total += Math.round(sale.total * 100);
  }
  return (
    <div className="mx-4 mb-4 p-4 rounded-xl bg-slate-50 grid gap-3 grid-cols-2 md:grid-cols-4">
      <div>
        <small>Priced sales · EGP</small>
        <b className="text-lg">
          {(total / 100).toLocaleString('en', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </b>
        {unpriced > 0 && <small>{unpriced} unpriced lines excluded</small>}
      </div>
      <div>
        <small>Sales lines</small>
        <b className="text-lg">{lines.length}</b>
        <small>
          {lines.filter((s) => s.kind === 'Material').length} raw ·{' '}
          {lines.filter((s) => s.kind !== 'Material').length} finished
        </small>
      </div>
      <div>
        <small>Quantity sold</small>
        {[...units].map(([unit, qty]) => (
          <b className="block" key={unit}>
            {qty.toLocaleString('en', { maximumFractionDigits: 2 })} {unit}
          </b>
        ))}
      </div>
      <div>
        <small>Last recorded sale</small>
        <b>{lines[0]?.date.slice(0, 10) ?? '—'}</b>
        <small>{lines[0]?.item}</small>
      </div>
    </div>
  );
}
