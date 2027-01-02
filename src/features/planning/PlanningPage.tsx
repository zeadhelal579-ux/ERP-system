// Coordinate production, staging, shortages and stoppages from a role-aware shift board.
import { useSearchParams } from 'react-router-dom';
import { Handover } from './Handover';
import { stoppedMinutes } from './model';
import { useMemo, useState } from 'react';
import { usePlanning } from './usePlanning';
import { ArrowUpRight, CalendarDays, PackageOpen, Timer, TriangleAlert, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { usePermissions } from '@/hooks/usePermissions';
import { day, matches, stamp, useCommand, useResource, type Lot } from '../operations/api';
import { Command, type Action } from '../operations/Command';
import { Dialog, Feedback, Filter, Segments } from '../operations/Controls';
import {
  key,
  money,
  requirements,
  scheduleDemand,
  shifts,
  type Board,
  type Recipe,
  type Work,
} from './model';
import { RecipeForm, ScheduleForm, Preview } from './PlanForms';

const labels = {
  stage: 'Stage materials',
  reverse: 'Return picks',
  start: 'Start run',
  pause: 'Pause line',
  resume: 'Resume line',
  cancel: 'Cancel order',
};
type Operation = keyof typeof labels;
type Task = { op: Operation; order: Work; recipe: Recipe };
const views = ['Work orders', 'Material needs', 'Recipes', 'Handover'];
const initial: Board = { orders: [], recipes: [] };
export function PlanningPage() {
  const { canWrite } = usePermissions();
  const production = canWrite('production'),
    store = canWrite('stock');
  const query = usePlanning();
  const [line, setLine] = useState(''),
    [shift, setShift] = useState('');
  const stock = useResource('lots'),
    lots = useMemo(() => stock.data ?? [], [stock.data]);
  const purchases = useResource('orders');
  const board = query.data ?? initial,
    { recipes, orders } = board;
  const [limit, more] = useState(24);
  const [params] = useSearchParams();
  const [view, select] = useState(views[0]),
    [filter, setFilter] = useState(params.has('order') ? 'All' : 'Open'),
    [term, search] = useState(params.has('order') ? 'WO-' + params.get('order') : '');
  const [message, notice] = useState('');
  const [form, open] = useState<{ type: 'recipe' | 'schedule'; base?: Recipe } | null>(null);
  const [action, choose] = useState<Action | null>(null);
  const [task, act] = useState<Task | null>(null);
  const demand = useMemo(() => scheduleDemand(board, lots), [board, lots]);
  const ready = !!stock.data && !stock.error && !query.error;
  function change(v: string, f = 'Open') {
    select(v);
    setLine('');
    setShift('');
    more(24);
    setFilter(f);
    search('');
    notice('');
  }
  function done(v: string, msg: string, f = 'Open') {
    open(null);
    choose(null);
    act(null);
    change(v, f);
    notice(msg);
  }
  const listed = orders
    .filter((w) => {
      if ((line && w.line !== line) || (shift && w.shift !== shift)) return false;
      const r = recipes.find((r) => r.id === w.recipeId);
      return (
        (/^WO-\d+$/i.test(term)
          ? term.toUpperCase() === 'WO-' + w.id
          : matches(
              term,
              'WO-' + w.id,
              w.line,
              w.shift,
              w.date,
              r?.productName,
              r?.name,
              w.batchNumber,
              ...w.picks.map((p) => p.lotCode)
            )) &&
        (filter === 'All' ||
          (filter === 'Open' ? !['Cancelled', 'Finished'].includes(w.status) : w.status === filter))
      );
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        shifts.indexOf(a.shift) - shifts.indexOf(b.shift) ||
        a.id - b.id
    );
  const needs = demand.filter((d) => matches(term, d.item.materialName, d.item.unit));
  const library = recipes.filter((r) =>
    matches(term, r.name, r.productName, ...r.items.map((i) => i.materialName))
  );
  const metric = [
    ['Planned', CalendarDays, orders.filter((o) => o.status === 'Planned').length],
    ['Staged', PackageOpen, orders.filter((o) => o.status === 'Staged').length],
    ['Paused', Timer, orders.filter((o) => o.status === 'Paused').length],
    ['Short materials', TriangleAlert, ready ? demand.filter((d) => d.missing > 0).length : '—'],
  ] as const;
  return (
    <div className="space-y-5">
      <header className="heading">
        <div>
          <h1>Planning</h1>
          <p>Coordinate shifts, check recipes and stage approved lots.</p>
        </div>
        {canWrite('schedule') && (
          <div className="actions">
            <button
              className="secondary"
              onClick={() => open({ type: 'recipe' })}
              disabled={!ready}
            >
              New recipe
            </button>
            <button
              className="primary"
              onClick={() => open({ type: 'schedule' })}
              disabled={!recipes.length || !ready}
            >
              <Plus size={16} />
              Schedule work order
            </button>
          </div>
        )}
      </header>
      <div className="metrics">
        {metric.map(([title, Icon, count]) => (
          <button
            key={title}
            onClick={() =>
              title === 'Short materials' ? change(views[1]) : change(views[0], title)
            }
          >
            <Icon size={18} />
            {title}
            <strong
              className={
                count && typeof count === 'number' && ['Short materials', 'Paused'].includes(title)
                  ? '!text-amber-800'
                  : ''
              }
            >
              {query.data ? count : '—'}
            </strong>
          </button>
        ))}
      </div>
      <Segments items={views} active={view} set={(v) => change(v)} />
      {message && (
        <p role="status" className="notice bg-teal-50 text-teal-900">
          {message}
        </p>
      )}
      <Feedback query={stock} />
      <Feedback query={query} />
      {query.data && view === views[3] && <Handover board={board} />}
      {query.data && view !== views[3] && (
        <section className="panel">
          <div className="toolbar">
            <Filter
              value={term}
              set={search}
              placeholder={
                view === views[0]
                  ? 'Order, product, line, shift, date or lot'
                  : 'Find a material or product'
              }
            />
            {view === views[0] && (
              <>
                <select
                  className="control"
                  aria-label="Order line"
                  value={line}
                  onChange={(e) => setLine(e.target.value)}
                >
                  <option value="">All lines</option>
                  {[...new Set(orders.map((w) => w.line))].sort().map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                <select
                  className="control"
                  aria-label="Order shift"
                  value={shift}
                  onChange={(e) => setShift(e.target.value)}
                >
                  <option value="">All shifts</option>
                  {shifts.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select
                  className="control"
                  aria-label="Order status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  {[
                    'Open',
                    'All',
                    'Planned',
                    'Staged',
                    'Running',
                    'Paused',
                    'Finished',
                    'Cancelled',
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </>
            )}
          </div>
          {view === views[0] && (
            <>
              <div className="hint flex gap-3 items-center">
                {listed.length.toLocaleString()} matching orders
                {(term || line || shift || filter !== 'Open') && (
                  <button className="text-link" onClick={() => change(views[0])}>
                    Reset filters
                  </button>
                )}
              </div>
              {!listed.length && (
                <div className="p-6 text-center border-t">
                  <b>No matching work orders</b>
                  <p className="my-2 text-slate-600">
                    {!recipes.length
                      ? 'Production needs to publish a recipe first.'
                      : 'Choose another status or schedule the next shift.'}
                  </p>
                  {canWrite('schedule') && !recipes.length && (
                    <Link className="text-link" to="/production">
                      Manage products <ArrowUpRight size={16} />
                    </Link>
                  )}
                </div>
              )}
              {listed.slice(0, limit).map((order) => {
                const recipe = recipes.find((r) => r.id === order.recipeId);
                return (
                  recipe && (
                    <OrderCard
                      key={order.id}
                      {...{
                        order,
                        recipe,
                        lots,
                        ready,
                        production,
                        store: canWrite('staging'),
                        act,
                      }}
                      busy={orders.some(
                        (w) => w.line === order.line && ['Running', 'Paused'].includes(w.status)
                      )}
                    />
                  )
                );
              })}
              {listed.length > limit && (
                <button className="secondary m-4" onClick={() => more(limit + 24)}>
                  Show more work orders
                </button>
              )}{' '}
            </>
          )}
          {view === views[1] && (
            <>
              <p className="hint">
                Open plans share one stock projection in date and shift order. Pending deliveries
                are excluded until approved.
              </p>
              {store && <Feedback query={purchases} />}
              {!needs.length && (
                <p className="notice">No matching material demand from planned orders.</p>
              )}
              {ready &&
                needs.map((n) => {
                  const pending = (purchases.data ?? [])
                    .filter(
                      (p) =>
                        p.status === 'Pending' &&
                        p.kind === 'Purchase' &&
                        p.materialName.toLowerCase() === n.item.materialName.toLowerCase() &&
                        p.unit === n.item.unit
                    )
                    .reduce((s, p) => s + p.quantity, 0);
                  return (
                    <article className="record" key={key(n.item)}>
                      <div className="min-w-0 flex-1 basis-52">
                        <b>{n.item.materialName}</b> · {n.item.category} · {n.item.physicalState}
                        <small>{n.orders.map((id) => 'WO-' + id).join(' · ')}</small>
                        <p>
                          {n.required} {n.item.unit} needed ·{' '}
                          {Number((n.required - n.missing).toFixed(2))} covered
                        </p>
                        {store && pending > 0 && (
                          <small>
                            {pending} {n.item.unit} on supplier orders for this name and unit
                          </small>
                        )}
                      </div>
                      <div>
                        <span className={'flag ' + (n.missing ? 'danger' : '')}>
                          {n.missing ? 'Short ' + n.missing + ' ' + n.item.unit : 'Covered'}
                        </span>
                        {n.firstShortage && <small>Required by {n.firstShortage}</small>}
                      </div>
                      {store && n.missing > 0 && (
                        <button
                          className="secondary"
                          onClick={() =>
                            choose({
                              title: 'Order supplies',
                              suggestion: {
                                name: n.item.materialName,
                                unit: n.item.unit,
                                quantity: n.missing,
                                reason:
                                  'Shift demand · ' +
                                  n.item.category +
                                  ' · ' +
                                  n.item.physicalState +
                                  ' · ' +
                                  n.firstShortage,
                              },
                            })
                          }
                        >
                          Order supplies
                        </button>
                      )}
                    </article>
                  );
                })}
            </>
          )}
          {view === views[2] && (
            <>
              {!library.length && (
                <p className="notice">No matching recipes. Publish a recipe to schedule a run.</p>
              )}
              {library.map((r) => (
                <article key={r.id} className="record">
                  <div className="min-w-0 flex-1 basis-72">
                    <b>{r.productName}</b> <span className="flag">v{r.revision}</span>
                    <small>
                      {r.name} · {r.output} {r.unit} per run
                    </small>
                    <details>
                      <summary className="text-link cursor-pointer">
                        {r.items.length} inputs ·{' '}
                        {money(r.items.reduce((s, i) => s + i.unitCost * i.quantity, 0))} per run
                      </summary>
                      {r.items.map((i) => (
                        <p key={key(i)} className="mt-2">
                          {i.materialName} · {i.quantity} {i.unit} × {money(i.unitCost)}
                        </p>
                      ))}
                    </details>
                  </div>
                  {canWrite('schedule') && (
                    <div className="actions">
                      <button
                        className="secondary"
                        disabled={!ready}
                        onClick={() => open({ type: 'recipe', base: r })}
                      >
                        New revision
                      </button>
                      <button
                        className="primary"
                        disabled={!ready}
                        onClick={() => open({ type: 'schedule', base: r })}
                      >
                        Schedule
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </>
          )}
        </section>
      )}
      {form?.type === 'recipe' && (
        <RecipeForm
          lots={lots}
          base={form.base}
          close={() => open(null)}
          done={() => done(views[2], 'Recipe published. Schedule a run from this revision.')}
        />
      )}
      {form?.type === 'schedule' && (
        <ScheduleForm
          {...{ lots, recipes, orders }}
          base={form.base}
          close={() => open(null)}
          done={() =>
            done(views[0], 'Order scheduled. Warehouse can now stage the inputs.', 'Planned')
          }
        />
      )}
      {action && (
        <Command
          action={action}
          lots={lots}
          close={() => choose(null)}
          done={() => done(views[1], 'Supplier order placed. Track delivery in Inventory.')}
        />
      )}
      {task && (
        <Confirm
          {...task}
          lots={lots}
          close={() => act(null)}
          done={() =>
            done(
              views[0],
              'WO-' +
                task.order.id +
                ' · ' +
                {
                  stage: 'Materials staged',
                  reverse: 'Picks returned',
                  cancel: 'Order cancelled',
                  pause: 'Line paused',
                  resume: 'Line resumed',
                  start: 'Production started',
                }[task.op],
              task.op === 'cancel' ? 'Cancelled' : 'Open'
            )
          }
        />
      )}
    </div>
  );
}
function OrderCard({
  order: w,
  recipe: r,
  lots,
  ready,
  production,
  store,
  act,
  busy,
}: {
  order: Work;
  recipe: Recipe;
  lots: Lot[];
  ready: boolean;
  production: boolean;
  store: boolean;
  act: (t: Task) => void;
  busy: boolean;
}) {
  const planned = w.status === 'Planned',
    staged = w.status === 'Staged',
    running = w.status === 'Running',
    paused = w.status === 'Paused',
    finished = w.status === 'Finished';
  const needs = requirements(r, w.target, w.date, lots);
  const shortage = needs.filter((n) => n.missing);
  const blocked = w.picks.some(
    (p) => !p.reversedAt && (p.isRecalled || !p.isQCApproved || p.expiryDate.slice(0, 10) <= day())
  );
  const cost = needs.reduce((s, n) => s + n.cost, w.overhead);
  const downtime = stoppedMinutes(w);
  const trigger = (op: Operation, disabled = false, primary = true) => (
    <button
      className={primary ? 'primary' : 'secondary'}
      disabled={disabled}
      onClick={() => act({ order: w, recipe: r, op })}
    >
      {labels[op]}
    </button>
  );
  return (
    <article className="p-4 border-t space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex-1 min-w-0 basis-56">
          <div className="actions">
            <b className="text-base">{w.line}</b>
            <span
              className={
                'flag ' +
                (paused ? 'danger' : planned ? 'waiting' : w.status === 'Cancelled' ? 'muted' : '')
              }
            >
              {w.status}
            </span>
            <span className="text-slate-600">WO-{w.id}</span>
          </div>
          <small>
            {w.date} · {w.shift} {w.date < day() && (planned || staged) && ' · Overdue'}
          </small>
        </div>
        <div className="flex-1 min-w-0 basis-52">
          <b>{r.productName}</b>
          <small>
            {r.name} v{r.revision} · {w.target} {r.unit}
          </small>
        </div>
        <div className="min-w-0">
          <b>{money(cost)}</b>
          <small>Standard estimate</small>
        </div>
      </div>
      {planned &&
        ready &&
        (shortage.length ? (
          <p className="notice waiting">
            Short ·{' '}
            {shortage
              .map((n) => n.item.materialName + ' ' + n.missing + ' ' + n.item.unit)
              .join(' · ')}
          </p>
        ) : (
          <p className="text-teal-800">Stock covers this order on its own</p>
        ))}
      {staged && (blocked || busy || w.date > day()) && (
        <p className="notice waiting">
          {blocked
            ? 'A staged lot is blocked. Return picks and stage again.'
            : busy
              ? 'Line occupied by another run.'
              : 'Start available from ' + w.date + ' UTC.'}
        </p>
      )}
      {paused && (
        <p className="notice danger">Stopped · {w.stops.find((s) => !s.endedAt)?.reason}</p>
      )}
      {w.isHeld && (
        <p className="notice danger">
          Quality hold · Contact Quality before resuming or finishing.
        </p>
      )}
      {w.cancellation && <p className="notice">{w.cancellation}</p>}
      {w.batchNumber && (
        <p>
          {w.batchNumber} · {w.currentState?.replace(/_/g, ' ')} · {downtime.toFixed(1)} min stopped
        </p>
      )}
      {finished && (
        <div className="notice">
          <b>
            {w.produced} {r.unit} produced · {(((w.produced ?? 0) * 100) / w.target).toFixed(1)}%
            yield
          </b>{' '}
          · {w.produced ? money(cost / w.produced) + ' / ' + r.unit : 'No output'}
        </div>
      )}
      <div className="actions justify-between">
        <details className="min-w-0 flex-1 basis-56 open:basis-full">
          <summary className="text-link cursor-pointer">Materials, costs &amp; stops</summary>
          <div className="bg-slate-50 rounded-lg mt-3 p-3 space-y-3">
            <Preview
              recipe={r}
              target={w.target}
              date={w.date}
              lots={lots}
              overhead={w.overhead}
              stock={planned && ready}
            />
            {w.picks.map((p, i) => (
              <p key={i}>
                {p.materialName} · {p.lotCode} · {p.quantity} {p.unit}{' '}
                {p.reversedAt && ' · Returned ' + stamp(p.reversedAt)}
              </p>
            ))}
            {w.createdAt && (
              <p>
                Started {stamp(w.createdAt)} {w.finishedAt && ' · Finished ' + stamp(w.finishedAt)}
              </p>
            )}
            {w.stops.map((s, i) => (
              <div key={i} className="trail">
                <b>{s.reason}</b> · {stamp(s.startedAt)}
                <p>{s.endedAt ? s.resolution + ' · ' + stamp(s.endedAt) : 'Waiting to resume'}</p>
              </div>
            ))}
          </div>
        </details>
        {planned && production && trigger('cancel', false, false)}
        {planned && store && trigger('stage', !ready || !!shortage.length)}
        {staged && store && trigger('reverse', false, false)}
        {staged && production && trigger('start', blocked || busy || w.date > day())}
        {running && production && trigger('pause', false, false)}
        {paused && production && trigger('resume', !!w.isHeld)}
        {running && production && !w.isHeld && (
          <Link className="primary" to={'/production?batch=' + w.batchNumber}>
            Finish in production <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
    </article>
  );
}
function Confirm({
  op,
  order,
  recipe,
  lots,
  close,
  done,
}: Task & { lots: Lot[]; close: () => void; done: () => void }) {
  const command = useCommand(done);
  return (
    <Dialog title={labels[op] + ' · WO-' + order.id} close={close} busy={command.isPending}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          command.mutate({
            path: '/planning/orders/' + order.id + '/' + op,
            body: { version: order.version, reason: new FormData(e.currentTarget).get('reason') },
          });
        }}
      >
        <p>
          {order.line} · {recipe.productName} · {order.target} {recipe.unit}
        </p>
        {op === 'stage' && (
          <>
            <Preview
              recipe={recipe}
              lots={lots}
              date={order.date}
              target={order.target}
              overhead={order.overhead}
            />
            <p className="notice waiting">
              Staging deducts all inputs together. FIFO picks are checked again when saved.
            </p>
          </>
        )}
        {op === 'start' ? (
          <p className="notice">
            Starting commits the staged lots to this batch. Picks cannot be returned after starting.
          </p>
        ) : (
          op !== 'stage' && (
            <label className="field">
              {op === 'resume' ? 'Resolution' : 'Reason'}
              <textarea required maxLength={300} name="reason" />
            </label>
          )
        )}
        {command.error && (
          <p role="alert" className="notice danger">
            {command.error.message}
          </p>
        )}
        <button className="primary w-full" disabled={command.isPending}>
          {labels[op]}
        </button>
      </form>
    </Dialog>
  );
}
