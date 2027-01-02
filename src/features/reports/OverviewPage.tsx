// Provide live workload counts, expiry actions and stock balances grouped by unit.
import { LineOverview } from './LineOverview';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Activity } from 'lucide-react';
import { day, status, useResource } from '../operations/api';
import { Feedback } from '../operations/Controls';
import { useDashboardStats } from './hooks';
export function OverviewPage() {
  const stats = useDashboardStats();
  const lots = useResource('lots'),
    orders = useResource('orders'),
    runs = useResource('output');
  const expiring = (lots.data ?? [])
    .filter((m) => m.currentQuantity > 0 && m.expiryDate.slice(0, 10) <= day(7))
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const work = [
    [
      'Supplier orders',
      orders.data?.filter((o) => o.kind === 'Purchase' && o.status === 'Pending').length,
      '/inventory?queue=open&kind=Purchase',
    ],
    [
      'Production requests',
      orders.data?.filter((o) => o.kind === 'Production' && o.status === 'Pending').length,
      '/inventory?queue=open&kind=Production',
    ],
    [
      'Lots awaiting inspection',
      lots.data?.filter((l) => !l.isQCApproved && !l.expired).length,
      '/lab?queue=pending',
    ],
    ['Batches on hold', runs.data?.filter((r) => r.isHeld).length, '/production?queue=held'],
  ] as const;
  const batches = stats.data
    ? ([
        ['In production', stats.data.inProductionCount],
        ['Waiting for lab', stats.data.waitingQcCount],
        ['Awaiting approval', stats.data.pendingApprovalCount],
        ['Quarantined', stats.data.quarantineCount],
        ['Shipped', stats.data.shippedCount],
        ['Reworked', stats.data.totalReworkedBatches],
      ] as const)
    : [];
  return (
    <div className="space-y-6">
      <header className="heading">
        <div>
          <h1>Overview</h1>
          <p>Warehouse queues, quality alerts and production totals.</p>
        </div>
        <div className="actions">
          <Link to="/planning" className="secondary">
            Shift planning
          </Link>
          <Link to="/recall" className="secondary">
            Lot recall <ArrowUpRight size={16} />
          </Link>
        </div>
      </header>
      <div className="metrics">
        {work.map(([label, count, to]) => (
          <Link to={to} key={label}>
            <ArrowUpRight size={17} />
            {label}
            <strong>{count ?? '—'}</strong>
          </Link>
        ))}
      </div>
      <Feedback query={orders} />
      <LineOverview />
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-bold flex gap-2 items-center">
            <Activity size={18} />
            Production activity
          </h2>
          <Feedback query={stats} />
          {stats.data && (
            <>
              <p className="my-4 text-slate-600">
                <b className="text-3xl text-slate-900">{stats.data.totalBatches}</b> total batches
              </p>
              {batches.map(([label, count]) => (
                <div
                  key={label}
                  className="grid items-center gap-2 py-2 grid-cols-[8.5rem_1fr_3rem]"
                >
                  <span>{label}</span>
                  <div className="bg-slate-100 h-2 rounded-full">
                    <div
                      className="bg-teal-600 h-full rounded-full"
                      style={{ width: (100 * count) / Math.max(1, stats.data.totalBatches) + '%' }}
                    />
                  </div>
                  <b className="text-right">{count}</b>
                </div>
              ))}
            </>
          )}
        </section>
        <section className="panel p-5">
          <h2 className="font-bold">Expired or due within 7 days</h2>
          <Feedback
            query={lots}
            empty={!expiring.length ? 'No stocked lots due in the next seven days.' : ''}
          />
          {expiring.slice(0, 5).map((l) => (
            <Link
              to={
                '/lab?id=' +
                l.id +
                '&lot=' +
                encodeURIComponent(l.lotCode ?? l.materialName) +
                (l.expired ? '&expired=1' : '')
              }
              key={l.id}
              className="record px-0 py-3 mt-2 hover:bg-teal-50"
            >
              <div>
                <b>
                  {l.materialName} · {l.currentQuantity} {l.unit}
                </b>
                <small>{l.lotCode}</small>
              </div>
              <span className={'flag ' + (status(l) === 'Expired' ? 'danger' : 'waiting')}>
                {l.expiryDate.slice(0, 10)}
              </span>
            </Link>
          ))}
          <Link to="/lab?expired=1" className="text-link mt-4">
            Review expired lots in Lab / QC →
          </Link>
        </section>
      </div>
      <section className="panel">
        <div className="toolbar">
          <h2 className="font-bold">Production totals by primary unit</h2>
          <Link className="text-link" to="/production">
            View batches →
          </Link>
        </div>
        <Feedback query={runs} empty={!runs.data?.length ? 'No production recorded yet.' : ''} />
        {[...new Set(runs.data?.map((r) => r.unit))].map((unit) => {
          const rows = (runs.data ?? []).filter((r) => r.unit === unit);
          return (
            <div className="record" key={unit}>
              {(
                [
                  'issuedMaterialQty',
                  'producedQty',
                  'returnedMaterialQty',
                  'scrapQty',
                  'shipped',
                ] as const
              ).map((key, i) => (
                <div key={key}>
                  <small>
                    {['Issued / target', 'Produced', 'Returned', 'Line scrap', 'Shipped'][i]}
                  </small>
                  <b>
                    {rows
                      .reduce(
                        (s, r) =>
                          s +
                          (key === 'issuedMaterialQty'
                            ? (r.targetQty ?? r.issuedMaterialQty)
                            : r[key]),
                        0
                      )
                      .toLocaleString()}{' '}
                    {unit}
                  </b>
                </div>
              ))}
            </div>
          );
        })}
      </section>
    </div>
  );
}
