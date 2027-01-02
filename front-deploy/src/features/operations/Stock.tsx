// Search the complete catalog and act on the first eligible lot in receipt order.
import { useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { ArrowUpRight, PackagePlus, Truck, FlaskConical, Boxes } from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { day, matches, stamp, status, usable, useResource, type Lot, type Order } from './api';
import { Command, type Action } from './Command';
import { Dialog, Feedback, Filter, Segments } from './Controls';
import { Flag, LotHistory } from './History';
import { OutputList } from './OutputList';

export function Stock({ production = false }: { production?: boolean }) {
  const { canWrite } = usePermissions();
  const manage = canWrite('stock') && !production;
  const lots = useResource('lots'),
    orders = useResource('orders');
  const [params] = useSearchParams();
  const [tab, select] = useState(
    params.has('order') || params.get('queue') === 'open'
      ? params.get('kind') === 'Purchase' && !production
        ? 'Supplier orders'
        : 'Production requests'
      : params.has('batch') && !production
        ? 'Finished goods'
        : production
          ? 'Available materials'
          : 'Raw materials'
  );
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState('');
  const items = (lots.data ?? []).filter(
    (l) => !production || (l.isQCApproved && l.currentQuantity > 0 && status(l) !== 'Expired')
  );
  const pending = (orders.data ?? []).filter(
    (o) => o.status === 'Pending' && o.kind === 'Production'
  ).length;
  const tabs = production
    ? ['Available materials', 'Production requests']
    : ['Raw materials', 'Supplier orders', 'Production requests', 'Finished goods'];
  const [openOnly, setOpenOnly] = useState(params.get('queue') === 'open');
  const metrics = [
    { label: 'Stock lots', value: items.length, icon: Boxes, tab: 'Raw materials' },
    {
      label: 'Awaiting lab',
      value: items.filter((l) => status(l) === 'Awaiting lab').length,
      icon: FlaskConical,
      tab: 'Awaiting lab',
    },
    {
      label: 'Expired',
      value: items.filter((l) => status(l) === 'Expired').length,
      icon: PackagePlus,
      tab: 'Expired',
    },
    { label: 'Open requests', value: pending, icon: Truck, tab: 'Production requests' },
  ];
  const [filter, setFilter] = useState('All statuses');
  function navigate(next: string) {
    setOpenOnly(false);
    select(next);
    setMessage('');
    setFilter('All statuses');
  }
  return (
    <div className="space-y-5">
      {!production && (
        <>
          <header className="heading">
            <div>
              <h1>Inventory</h1>
              <p>Follow each lot from receipt to release and dispatch.</p>
            </div>
            {manage && (
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => setAction({ title: 'Order supplies' })}
                >
                  Order supplies
                </button>
                <button
                  className="primary"
                  onClick={() => setAction({ title: 'Receive Material' })}
                >
                  <PackagePlus size={17} />
                  Receive Material
                </button>
              </div>
            )}
          </header>
          <div className="metrics">
            {metrics.map((m) => (
              <button
                key={m.label}
                onClick={() => {
                  navigate(tabs.includes(m.tab) ? m.tab : tabs[0]);
                  if (!tabs.includes(m.tab)) setFilter(m.tab);
                  if (m.tab === 'Production requests') setOpenOnly(true);
                }}
              >
                <m.icon size={18} />
                {m.label}
                <strong>{lots.isLoading || orders.isLoading ? '…' : m.value}</strong>
              </button>
            ))}
          </div>
        </>
      )}
      <Segments items={tabs} active={tab} set={navigate} />
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {tab === tabs[0] ? (
        <>
          <Feedback query={lots} />
          {lots.data && (
            <LotList
              items={items}
              filter={filter}
              setFilter={setFilter}
              production={production}
              manage={manage}
              act={setAction}
            />
          )}
        </>
      ) : tab === 'Finished goods' ? (
        <OutputList />
      ) : (
        <>
          <Feedback query={orders} />
          <Orders
            key={tab + openOnly}
            openOnly={openOnly}
            orders={(orders.data ?? []).filter(
              (o) => o.kind === (tab === 'Supplier orders' ? 'Purchase' : 'Production')
            )}
            lots={items}
            manage={manage}
            act={setAction}
          />
        </>
      )}
      {action && (
        <Command
          action={action}
          lots={items}
          close={() => setAction(null)}
          done={() => {
            setMessage(action.title + ' · Saved successfully');
            if (action.title === 'Receive Material' && !action.order) setFilter('All statuses');
            if (action.title === 'Order supplies') select('Supplier orders');
            if (action.title === 'Request material') select('Production requests');
            setAction(null);
          }}
        />
      )}
    </div>
  );
}
type Act = (action: Action) => void;
function LotList({
  items,
  manage,
  production,
  act,
  filter,
  setFilter,
}: {
  items: Lot[];
  manage: boolean;
  production: boolean;
  act: Act;
  filter: string;
  setFilter: (value: string) => void;
}) {
  const [params] = useSearchParams();
  const [term, search] = useState(params.get('lot') ?? ''),
    [category, select] = useState('All categories');
  const [selected, view] = useState<Lot | null>(null);
  const { canWrite } = usePermissions();
  const [limit, show] = useState(12);
  const rows = items
    .filter(
      (l) =>
        (category === 'All categories' || category === l.category) &&
        matches(term, l.materialName, l.description, l.lotCode, l.supplierLot, l.supplierName) &&
        (filter === 'All statuses' ||
          filter === status(l) ||
          (filter === 'FIFO' && usable(l)) ||
          (filter === 'Due in 7 days' &&
            l.currentQuantity > 0 &&
            status(l) !== 'Expired' &&
            l.expiryDate.slice(0, 10) <= day(7)))
    )
    .sort((a, b) => Number(a.currentQuantity <= 0) - Number(b.currentQuantity <= 0) || a.id - b.id);
  return (
    <section className="panel">
      <div className="toolbar">
        <Filter value={term} set={search} placeholder="Material, description, lot or supplier" />
        <select
          aria-label="Category"
          className="control"
          value={category}
          onChange={(e) => select(e.target.value)}
        >
          {['All categories', 'Ingredient', 'Packaging', 'Other'].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Status"
          className="control"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {[
            'All statuses',
            'FIFO',
            'Due in 7 days',
            'Approved',
            'Passed on retest',
            'Awaiting lab',
            'Recalled',
            'Failed',
            'Expired',
            'Depleted',
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <p className="hint">
        {rows.length} lots · Stocked first · FIFO marks the next eligible lot for each material and
        unit.
      </p>
      {!rows.length && (
        <p className="notice">
          No matching lots.{' '}
          {term || filter !== 'All statuses' || category !== 'All categories' ? (
            <button
              className="underline"
              onClick={() => {
                search('');
                select('All categories');
                setFilter('All statuses');
              }}
            >
              Clear filters
            </button>
          ) : production ? (
            'Ask the warehouse to check QC and available stock.'
          ) : (
            'Receive a material to begin.'
          )}
        </p>
      )}
      {rows.slice(0, limit).map((lot) => (
        <div key={lot.id} className="lot-row">
          <div className="min-w-0">
            <div className="actions">
              {production ? (
                <b>{lot.materialName}</b>
              ) : (
                <button className="text-link" onClick={() => view(lot)}>
                  {lot.materialName}
                  <ArrowUpRight size={14} />
                </button>
              )}
              {usable(lot) && <span className="flag">FIFO</span>}
            </div>
            <small>
              {lot.description || lot.category} · {lot.physicalState}
            </small>
            <span className="font-mono text-xs break-all">{lot.lotCode ?? '#' + lot.id}</span>
          </div>
          <div>
            <b>
              {lot.currentQuantity.toLocaleString()} {lot.unit}
            </b>
            <small>{lot.supplierName}</small>
          </div>
          <div>
            <Flag lot={lot} />
            <small className={lot.expiryDate.slice(0, 10) <= day(7) ? 'text-red-700' : ''}>
              Exp. {lot.expiryDate.slice(0, 10)}
            </small>
          </div>
          <div className="actions">
            {production && canWrite('production') && usable(lot) && (
              <button className="secondary" onClick={() => act({ title: 'Request material', lot })}>
                Request material
              </button>
            )}
            {manage && usable(lot) && (
              <>
                <button className="primary" onClick={() => act({ title: 'Issue', lot })}>
                  Issue
                </button>
              </>
            )}
            {!production && canWrite('sales') && usable(lot) && (
              <button className="secondary" onClick={() => act({ title: 'Sell material', lot })}>
                Sell
              </button>
            )}
            {manage && !lot.isRecalled && status(lot) !== 'Expired' && lot.currentQuantity > 0 && (
              <button className="secondary" onClick={() => act({ title: 'Record scrap', lot })}>
                Scrap
              </button>
            )}
            {!lot.isRecalled &&
              !usable(lot) &&
              lot.isQCApproved &&
              lot.currentQuantity > 0 &&
              status(lot) !== 'Expired' && <small>Older lot first</small>}
            {lot.isRecalled && (
              <small className="text-red-800">Movement blocked · Contact Quality</small>
            )}
            {status(lot) === 'Expired' && <small>QC extension required</small>}
          </div>
        </div>
      ))}
      {rows.length > limit && (
        <button className="secondary m-4" onClick={() => show(limit + 24)}>
          Show more lots
        </button>
      )}
      {selected && (
        <Dialog title="Lot activity" close={() => view(null)}>
          <LotHistory lot={items.find((m) => m.id === selected.id) ?? selected} />
        </Dialog>
      )}
    </section>
  );
}
function Orders({
  orders,
  lots,
  manage,
  act,
  openOnly,
}: {
  openOnly: boolean;
  orders: Order[];
  lots: Lot[];
  manage: boolean;
  act: Act;
}) {
  const [params] = useSearchParams();
  const [term, search] = useState(params.has('order') ? '#' + params.get('order') : ''),
    [filter, set] = useState(openOnly ? 'Open' : 'All orders');
  const [count, more] = useState(30);
  const rows = orders.filter(
    (o) =>
      (term.startsWith('#')
        ? term === '#' + o.id
        : matches(
            term,
            o.id,
            o.materialName,
            o.lotCode,
            o.requester,
            o.supplierName,
            o.reason,
            o.status
          )) &&
      (filter === 'All orders' || (filter === 'Open') === (o.status === 'Pending'))
  );
  return (
    <div className="panel">
      <div className="toolbar">
        <Filter value={term} set={search} placeholder="Order, material, lot or requester" />
        <Segments active={filter} set={set} items={['All orders', 'Open', 'Closed']} />
      </div>
      {!rows.length && <p className="notice">No matching orders.</p>}
      {rows.slice(0, count).map((order) => {
        const lot = lots.find((l) => l.id === order.rawMaterialId);
        return (
          <article className="record" key={order.id}>
            <div>
              <b>
                #{order.id} · {order.materialName} · {order.quantity} {order.unit}
              </b>{' '}
              <span className={'flag ' + (order.status === 'Pending' ? 'waiting' : '')}>
                {order.status}
              </span>
              <small>
                {order.requester} · {stamp(order.requestedAt)} · {order.supplierName}{' '}
                {order.lotCode}
              </small>
              <p>{order.reason}</p>
              {order.closedAt && (
                <small>
                  {order.closer} · {stamp(order.closedAt)} · {order.resolution}
                </small>
              )}
            </div>
            {manage && order.status === 'Pending' && (
              <div className="actions">
                {order.kind === 'Purchase' ? (
                  <button
                    className="primary"
                    onClick={() => act({ title: 'Receive Material', order })}
                  >
                    Receive order
                  </button>
                ) : lot && usable(lot) && lot.currentQuantity >= order.quantity ? (
                  <button className="primary" onClick={() => act({ title: 'Issue', order, lot })}>
                    Issue request
                  </button>
                ) : (
                  <span className="flag danger">Check stock, expiry or FIFO</span>
                )}
                <button className="secondary" onClick={() => act({ title: 'Close order', order })}>
                  {order.kind === 'Purchase' ? 'Cancel order' : 'Reject'}
                </button>
              </div>
            )}
          </article>
        );
      })}
      {rows.length > count && (
        <button className="secondary m-4" onClick={() => more(count + 30)}>
          Show more orders
        </button>
      )}{' '}
    </div>
  );
}
