// Track source-lot containment and document a separate outcome for every outgoing delivery.
import { useState } from 'react';
import { ShieldAlert, CheckCircle2, ArrowRight } from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { Dialog, Feedback } from '../operations/Controls';
import { stamp, useCommand } from '../operations/api';
import type { RecallReport } from './api';

import { useCases, type Incident, type Target } from './useCases';
export function RecallIndex({ select }: { select: (code: string) => void }) {
  const query = useCases(),
    rows = query.data ?? [],
    active = rows.filter((c) => !c.closedAt);
  const [archive, set] = useState(false);
  const list = archive ? rows.filter((c) => c.closedAt) : active;
  return (
    <div className="panel">
      <div className="toolbar">
        <h2 className="actions font-semibold">
          <ShieldAlert size={18} />
          Recall cases
        </h2>
        <div className="segments">
          {['Open', 'Closed'].map((s, i) => (
            <button key={s} aria-pressed={archive === !!i} onClick={() => set(!!i)}>
              {s} · {i ? rows.length - active.length : active.length}
            </button>
          ))}
        </div>
      </div>
      <Feedback
        query={query}
        empty={
          !list.length
            ? archive
              ? 'No closed cases.'
              : 'No open recalls. Trace a lot to review its impact.'
            : ''
        }
      />
      {list.map((c) => (
        <button key={c.id} className="record text-left w-full" onClick={() => select(c.lotCode)}>
          <span className="flex-1 basis-48 min-w-0">
            <b>
              RC-{c.id} · {c.materialName}
            </b>
            <small>
              {c.lotCode} · {stamp(c.openedAt)}
            </small>
            {c.reason}
          </span>
          <span className={'flag ' + (archive ? 'muted' : 'danger')}>
            {archive
              ? 'Closed'
              : c.targets.filter((t) => !t.reviewedAt).length + ' pending follow-ups'}
          </span>
          <ArrowRight size={18} />
        </button>
      ))}
    </div>
  );
}
type Action =
  | { type: 'open' }
  | { type: 'review'; incident: Incident; target: Target }
  | { type: 'close'; incident: Incident };
export function CasePanel({ report }: { report: RecallReport }) {
  const query = useCases(),
    canEdit = usePermissions().canWrite('recall');
  const [task, set] = useState<Action | null>(null);
  const [note, change] = useState('');
  const [message, notify] = useState('');
  const history = query.data?.filter((c) => c.rawMaterialId === report.materialId) ?? [];
  const active = history.find((c) => !c.closedAt);
  const pending = active?.targets.filter((t) => !t.reviewedAt).length ?? 0;
  const sent =
    (report.directSales?.length ?? 0) +
    report.batches.reduce(
      (n, b) =>
        n + Number(!!b.legacyClient) + b.pallets.filter((p) => p.state === 'Shipped').length,
      0
    );
  const cmd = useCommand(() => {
    notify(
      task?.type === 'open'
        ? 'Recall opened. Movements are blocked.'
        : task?.type === 'review'
          ? 'Follow-up saved.'
          : 'Case closed. Other holds remain in effect.'
    );
    set(null);
  });
  const open = (a: Action) => {
    cmd.reset();
    notify('');
    change('');
    set(a);
  };
  const label =
    task?.type === 'open'
      ? 'Open recall'
      : task?.type === 'close'
        ? 'Close recall'
        : 'Save follow-up';
  function submit() {
    if (!task || !note.trim()) return;
    if (task.type === 'open')
      cmd.mutate({
        path: '/recalls',
        body: { materialId: report.materialId, reason: note.trim() },
      });
    else
      cmd.mutate({
        path:
          '/recalls/' +
          task.incident.id +
          (task.type === 'close' ? '/close' : '/targets/' + task.target.id),
        body: { note: note.trim() },
      });
  }
  return (
    <section className="panel p-4 space-y-3">
      <Feedback query={query} />
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      <div className="heading">
        <div>
          <h2 className="font-semibold">Impact &amp; follow-up</h2>
          <small>
            {report.batches.length} linked batches · {sent} outgoing records
          </small>
        </div>
        {canEdit && !active && query.data && !query.error && (
          <button className="secondary !text-red-800" onClick={() => open({ type: 'open' })}>
            <ShieldAlert size={16} />
            Open recall
          </button>
        )}
      </div>
      {active && (
        <>
          <div className="notice danger">
            <b>RC-{active.id} · Movement blocked</b>
            <p>{active.reason}</p>
            <p>
              {active.owner} · {stamp(active.openedAt)}
            </p>
          </div>
          <p>
            Quality must document each delivery before closing this case. No messages are sent
            automatically.
          </p>
          <div className="actions justify-between">
            <b>
              {active.targets.length - pending} of {active.targets.length} reviewed
            </b>
            {canEdit && (
              <button
                className="secondary"
                disabled={!!pending}
                onClick={() => open({ type: 'close', incident: active })}
              >
                Close recall
              </button>
            )}
          </div>
          {active.targets.map((t) => (
            <div className="record !px-0" key={t.id}>
              <div className="min-w-0 flex-1 basis-52">
                <b>{t.destination}</b>
                <p>
                  {t.reference} · {t.quantity} {t.unit}
                </p>
                <small>{stamp(t.shippedAt)}</small>
                {t.outcome && (
                  <div className="trail">
                    <b className="actions text-teal-800">
                      <CheckCircle2 size={14} />
                      Reviewed
                    </b>
                    {t.outcome}
                    <small>
                      {t.reviewer} · {stamp(t.reviewedAt)}
                    </small>
                  </div>
                )}
              </div>
              {canEdit && !t.reviewedAt && (
                <button
                  className="primary"
                  onClick={() => open({ type: 'review', incident: active, target: t })}
                >
                  Record follow-up
                </button>
              )}
            </div>
          ))}
        </>
      )}
      {history
        .filter((c) => c.closedAt)
        .map((c) => (
          <details key={c.id}>
            <summary className="text-link cursor-pointer">
              RC-{c.id} · Closed {stamp(c.closedAt)}
            </summary>
            <div className="trail">
              <p>
                {c.owner} · {stamp(c.openedAt)} · {c.reason}
              </p>
              <p>{c.batches.join(' · ')}</p>
              {c.targets.map((t) => (
                <div key={t.id} className="mt-2">
                  {t.reference} · {t.destination} · {t.quantity} {t.unit}
                  <small>
                    {t.outcome} · {t.reviewer} · {stamp(t.reviewedAt)}
                  </small>
                </div>
              ))}
              <b>Resolution · {c.resolution}</b> · {c.closer}
            </div>
          </details>
        ))}
      {task && (
        <Dialog title={label} close={() => set(null)} busy={cmd.isPending}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <b>
              {report.materialName} · {report.lotCode}
            </b>
            <p className="notice waiting">
              {task.type === 'open'
                ? 'Block this lot and its linked runs. Existing shipments require follow-up.'
                : task.type === 'close'
                  ? 'Release this recall lock on the lot and linked batches. Other quality controls remain active. No stock will be returned.'
                  : task.target.destination +
                    ' · ' +
                    task.target.reference +
                    ' · ' +
                    task.target.quantity +
                    ' ' +
                    task.target.unit}
            </p>
            <label className="field">
              {task.type === 'open'
                ? 'Recall reason'
                : task.type === 'close'
                  ? 'Release justification'
                  : 'Follow-up outcome'}
              <textarea
                required
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            {cmd.error && (
              <p className="notice danger" role="alert">
                {cmd.error.message}
              </p>
            )}
            <button className="primary w-full" disabled={!note.trim() || cmd.isPending}>
              {label}
            </button>
          </form>
        </Dialog>
      )}
    </section>
  );
}
