// Print one shift's production, unfinished work and downtime without mixing output units.
import { useState } from 'react';
import { Printer } from 'lucide-react';
import { day, stamp } from '../operations/api';
import { shiftSummary, shifts, stoppedMinutes, type Board } from './model';

export function Handover({ board }: { board: Board }) {
  const [date, setDate] = useState(day()),
    [shift, choose] = useState('');
  const { rows, totals, stops, minutes } = shiftSummary(board, date, shift);
  const open = rows.filter((w) => w.status !== 'Finished').length;
  return (
    <section className="panel handover">
      <div className="toolbar print:hidden">
        <label className="field">
          Run date (UTC)
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          Shift
          <select value={shift} onChange={(e) => choose(e.target.value)}>
            <option value="">All shifts</option>
            {shifts.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button className="secondary" disabled={!rows.length} onClick={() => window.print()}>
          <Printer size={16} />
          Print handover
        </button>
      </div>
      <header className="p-4 border-t">
        <div className="mb-3 flex items-center gap-2 text-brand-700 font-bold tracking-wider">
          <img src="/favicon.svg" width="34" height="34" alt="" /> QATRA BEVERAGES{' '}
          <span lang="ar" className="font-normal tracking-normal">
            · قطرة للمشروبات
          </span>
        </div>
        <h2 className="font-bold text-lg">
          Shift handover · {date} · {shift || 'All shifts'}
        </h2>
        <small>Scheduled runs only · {stamp(new Date().toISOString())}</small>
        {!rows.length ? (
          <p className="notice">No active or completed orders for this shift.</p>
        ) : (
          <>
            <div className="my-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {totals.map(([unit, t]) => (
                <div key={unit} className="notice">
                  <b className="text-lg">
                    {t.produced} / {t.target} {unit}
                  </b>
                  <small>Produced / scheduled</small>
                  <div className="rounded-full bg-slate-200 h-2 my-2">
                    <div
                      className="h-full rounded-full bg-teal-700"
                      style={{ width: Math.min(100, (t.produced * 100) / t.target) + '%' }}
                    />
                  </div>
                  {t.finishedTarget
                    ? ((100 * t.produced) / t.finishedTarget).toFixed(1) +
                      '% yield on finished runs'
                    : 'No finished runs'}
                </div>
              ))}
            </div>
            <p className="font-semibold">
              {open} open · {rows.length - open} finished · {stops} stops · {minutes.toFixed(1)} min
              stopped
            </p>
          </>
        )}
      </header>
      {rows.map((w) => {
        const r = board.recipes.find((r) => r.id === w.recipeId)!;
        return (
          <article key={w.id} className="border-t p-4 break-inside-avoid">
            <div className="actions">
              <b>
                {w.line} · {w.shift} · WO-{w.id}
              </b>
              <span className={'flag ' + (w.status === 'Paused' ? 'danger' : '')}>{w.status}</span>
            </div>
            <p className="mt-1">
              {r.productName} · {r.name} v{r.revision} · {w.produced ?? 0} / {w.target} {r.unit}
            </p>
            <small>
              {w.batchNumber} {w.currentState?.replace(/_/g, ' ')}{' '}
              {w.stops.length > 0 && ' · ' + stoppedMinutes(w).toFixed(1) + ' min stopped'}
            </small>
            {w.stops.map((s, i) => (
              <div key={i} className="trail">
                <b>{s.reason}</b> · {stamp(s.startedAt)}
                <p>{s.endedAt ? s.resolution + ' · ' + stamp(s.endedAt) : 'Waiting to resume'}</p>
              </div>
            ))}
          </article>
        );
      })}
    </section>
  );
}
