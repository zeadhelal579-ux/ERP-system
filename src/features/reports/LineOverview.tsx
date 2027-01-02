// Link a selected shift to its orders and show only quantities actually reported.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Factory } from 'lucide-react';
import { day } from '../operations/api';
import { Feedback, Segments } from '../operations/Controls';
import { shifts, type Work } from '../planning/model';
import { usePlanning } from '../planning/usePlanning';

function stateOf(order: Work) {
  if (order.isHeld) return 'On hold';
  if (order.status !== 'Finished' || !order.currentState) return order.status;
  return {
    In_Production: 'Running',
    Waiting_QC: 'Awaiting lab',
    QC_Passed: 'Lab passed',
    QC_Failed: 'Lab failed',
    Ready_For_Shipping: 'Released',
    Quarantine: 'Quarantine',
    Rework_In_Progress: 'Rework',
    Destroyed: 'Destroyed',
    Shipped: 'Shipped',
  }[order.currentState];
}
function tone(label: string) {
  if (['Paused', 'Lab failed', 'Quarantine', 'Destroyed', 'On hold'].includes(label))
    return 'bg-red-50 text-red-800';
  if (['Awaiting lab', 'Rework'].includes(label)) return 'bg-amber-50 text-amber-900';
  if (['Planned', 'Cancelled', 'Shipped'].includes(label)) return 'bg-slate-100 text-slate-700';
  return label === 'Running' ? 'bg-teal-700 text-white' : 'bg-teal-50 text-teal-800';
}
export function LineOverview() {
  const query = usePlanning();
  const [date, setDate] = useState(day()),
    [shift, setShift] = useState(shifts[0]);
  const rows = (query.data?.orders ?? [])
    .filter((w) => w.date.slice(0, 10) === date && w.shift === shift)
    .sort((a, b) => a.line.localeCompare(b.line, undefined, { numeric: true }));
  const recipes = new Map(query.data?.recipes.map((r) => [r.id, r]));
  return (
    <section className="panel" aria-label="Production lines">
      <div className="toolbar">
        <h2 className="font-bold flex gap-2 items-center">
          <Factory size={18} className="text-teal-700" /> Production lines
        </h2>
        <div className="actions">
          <input
            type="date"
            className="control sm:!w-auto"
            aria-label="Production date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {date !== day() && (
            <button className="text-link" onClick={() => setDate(day())}>
              Today
            </button>
          )}
          <Segments items={shifts} active={shift} set={setShift} />
        </div>
      </div>
      <Feedback
        query={query}
        empty={!rows.length ? 'No work orders for this shift. Choose another date or shift.' : ''}
      />
      <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {rows.map((w) => {
          const recipe = recipes.get(w.recipeId);
          const label = stateOf(w);
          const complete = w.status === 'Finished' && w.produced != null;
          return (
            <Link
              key={w.id}
              to={'/planning?order=' + w.id}
              className="rounded-xl border border-slate-200 p-3 hover:bg-teal-50 hover:border-teal-500 focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <div className="flex justify-between items-center gap-2 flex-wrap">
                <b className="text-xs tracking-widest text-slate-600">{w.line}</b>
                <span className={'rounded-full px-2 py-1 text-xs font-semibold ' + tone(label)}>
                  {label}
                </span>
              </div>
              <div className="font-semibold text-sm mt-2 text-slate-900">
                {recipe?.productName ?? w.batchNumber ?? 'WO-' + w.id}
              </div>
              <div className="mt-1 flex justify-between items-center gap-1 flex-wrap text-xs text-slate-600">
                <span>
                  {complete ? 'Produced' : 'Target'}{' '}
                  {(complete ? w.produced : w.target)?.toLocaleString()} {recipe?.unit}
                </span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-teal-800">
                  WO-{w.id}
                  <ArrowUpRight size={14} />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
