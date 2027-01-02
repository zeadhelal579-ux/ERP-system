// Search branch destinations and reconcile material sales with finished shipments.
import { useState } from 'react';
import { LedgerSummary } from './LedgerSummary';
import { Link, useSearchParams } from 'react-router-dom';
import { usePermissions } from '@/hooks/usePermissions';
import { matches, stamp, useResource, usable } from './api';
import { Command, type Action } from './Command';
import { Feedback, Filter, Segments } from './Controls';
export function SalesPage() {
  const { canWrite } = usePermissions();
  const [limit, more] = useState(30);
  const [params] = useSearchParams();
  const [branch, setBranch] = useState(params.get('branch') ?? '');
  const [kind, setKind] = useState('All sales');
  const [from, start] = useState(''),
    [to, end] = useState('');
  function reset() {
    setBranch('');
    setKind('All sales');
    start('');
    end('');
    search('');
  }
  const manage = canWrite('sales');
  const [tab, select] = useState('Sales ledger'),
    [term, search] = useState('');
  const [action, open] = useState<Action | null>(null);
  const sales = useResource('sales'),
    buyers = useResource('customers'),
    lots = useResource('lots');
  const customers = (buyers.data ?? []).filter((c) => matches(term, c.code, c.name, c.area));
  const buyer = buyers.data?.find((c) => c.code === branch);
  const lines = (sales.data ?? []).filter(
    (s) =>
      (!branch || s.customerCode === branch) &&
      (!from || s.date.slice(0, 10) >= from) &&
      (!to || s.date.slice(0, 10) <= to) &&
      (kind === 'All sales' || (kind === 'Raw materials') === (s.kind === 'Material')) &&
      matches(
        term,
        s.kind,
        s.item,
        s.description,
        s.reference,
        s.customerCode,
        s.name,
        s.area,
        s.operator
      )
  );
  const available = (lots.data ?? []).filter(
    (l) => usable(l) && matches(term, l.materialName, l.description, l.lotCode)
  );
  function change(value: string) {
    more(30);
    select(value);
    reset();
  }
  return (
    <div className="space-y-5">
      <header className="heading">
        <div>
          <h1>Sales &amp; customers</h1>
          <p>Identify each delivery branch by its own customer code.</p>
        </div>
        {(manage || canWrite('dispatch')) && (
          <div className="actions">
            {manage && (
              <button className="secondary" onClick={() => open({ title: 'Add customer' })}>
                Add customer
              </button>
            )}
            {canWrite('dispatch') && (
              <Link className="primary" to="/pallets">
                Sell finished goods →
              </Link>
            )}
          </div>
        )}
      </header>
      <Segments
        active={tab}
        set={change}
        items={['Sales ledger', 'Customers', ...(manage ? ['Sell materials'] : [])]}
      />
      {branch && (
        <div className="panel p-4 heading">
          <div>
            <b>
              {buyer?.name ?? 'Branch'} · {branch}
            </b>
            <small>{buyer?.area} · Exact customer code</small>
          </div>
          <button className="secondary" onClick={() => setBranch('')}>
            All branches
          </button>
        </div>
      )}
      <section className="panel">
        <div className="toolbar">
          <Filter
            value={term}
            set={search}
            placeholder={
              tab === 'Sell materials'
                ? 'Material, description or lot'
                : 'Customer, code, area or reference'
            }
          />
          {tab === 'Sales ledger' && (
            <>
              <select
                className="control"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                aria-label="Sales type"
              >
                {['All sales', 'Raw materials', 'Finished goods'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <details className="basis-full">
                <summary className="text-link cursor-pointer">
                  Date range {from || to ? '· ' + (from || 'Start') + ' – ' + (to || 'Today') : ''}
                </summary>
                <div className="grid grid-cols-2 items-end gap-3 mt-3 sm:grid-cols-3">
                  <label className="field">
                    From (UTC)
                    <input
                      type="date"
                      value={from}
                      max={to || undefined}
                      onChange={(e) => start(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Through (UTC)
                    <input
                      type="date"
                      value={to}
                      min={from || undefined}
                      onChange={(e) => end(e.target.value)}
                    />
                  </label>
                  <button className="secondary" onClick={reset}>
                    Reset ledger
                  </button>
                </div>
              </details>
              {from && to && from > to && (
                <p className="notice danger">Select an end date on or after the start date.</p>
              )}
            </>
          )}
        </div>
        {tab === 'Customers' ? (
          <>
            <Feedback query={buyers} empty={!customers.length ? 'No matching customers.' : ''} />
            {customers.slice(0, limit).map((c) => (
              <div className="record" key={c.code}>
                <div>
                  <b>{c.name}</b>
                  <small>
                    {c.area} · {c.code}
                  </small>
                </div>
                <button
                  className="secondary"
                  onClick={() => {
                    select('Sales ledger');
                    search('');
                    setBranch(c.code);
                  }}
                >
                  View sales
                </button>
              </div>
            ))}
          </>
        ) : tab === 'Sell materials' ? (
          <>
            <Feedback
              query={lots}
              empty={!available.length ? 'No available lots for this search.' : ''}
            />
            <p className="hint">
              Only the oldest available lot per material, state, category and unit appears here.
            </p>
            {available.slice(0, limit).map((l) => (
              <div className="record" key={l.id}>
                <div>
                  <b>
                    {l.materialName} · {l.currentQuantity} {l.unit}
                  </b>{' '}
                  <span className="flag">FIFO</span>
                  <small>
                    {l.description} · {l.lotCode}
                  </small>
                </div>
                <button
                  className="primary"
                  onClick={() => open({ title: 'Sell material', lot: l })}
                >
                  Sell material
                </button>
              </div>
            ))}
          </>
        ) : (
          <>
            <Feedback query={sales} empty={!lines.length ? 'No sales in this view.' : ''} />
            {lines.length > 0 && <LedgerSummary lines={lines} />}
            {lines.slice(0, limit).map((s) => (
              <article className="record" key={s.kind + s.id}>
                <div>
                  <b>
                    {s.item} · {s.kind} #{s.id}
                  </b>
                  <small>
                    {s.reference} · {s.description}
                  </small>
                  <p>
                    {s.customerCode ? (
                      <button
                        className="text-link"
                        onClick={() => {
                          reset();
                          setBranch(s.customerCode!);
                          window.scrollTo(0, 0);
                        }}
                      >
                        {s.customerCode} · {s.name} · {s.area}
                      </button>
                    ) : (
                      s.name
                    )}
                  </p>
                  <small>
                    {stamp(s.date)} · {s.operator}
                  </small>
                  {s.reference && (
                    <Link
                      className="text-link"
                      to={
                        '/inventory?' +
                        (s.kind === 'Material' ? 'lot=' : 'batch=') +
                        encodeURIComponent(s.reference)
                      }
                    >
                      {s.kind === 'Material' ? 'View source lot' : 'View production batch'} →
                    </Link>
                  )}
                </div>
                <div>
                  <b>{s.total == null ? 'Unpriced' : 'EGP ' + s.total.toFixed(2)}</b>
                  <small>
                    {s.quantity} {s.unit} × {s.unitPrice ?? '—'}
                  </small>
                </div>
              </article>
            ))}
          </>
        )}
        {(tab === 'Customers' ? customers : tab === 'Sell materials' ? available : lines).length >
          limit && (
          <button className="secondary m-4" onClick={() => more(limit + 30)}>
            Show more records
          </button>
        )}
      </section>
      {action && (
        <Command
          action={action}
          close={() => open(null)}
          done={() => {
            change(action.title === 'Add customer' ? 'Customers' : 'Sales ledger');
            open(null);
          }}
        />
      )}
    </div>
  );
}
