// Monitor work in progress, quality release, pack balance and shipped stock.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StatusBadge } from '@/components/StatusBadge';
import { usePermissions } from '@/hooks/usePermissions';
import { FinishBatchModal } from '../production/components/FinishBatchModal';
import { SubmitResultModal } from '../lab/components/SubmitResultModal';
import { day, matches, stamp, useResource, type Output } from './api';
import { Filter, Feedback, Segments } from './Controls';
import { nextStep } from '../work/nextStep';
import { BatchJourney } from '../work/BatchJourney';
export function OutputList({ mode = 'stock' }: { mode?: 'production' | 'lab' | 'stock' }) {
  const query = useResource('output');
  const [params] = useSearchParams();
  const [term, search] = useState(params.get('batch') ?? ''),
    [filter, set] = useState(
      mode === 'lab' && !params.has('batch') ? 'Waiting for lab' : 'All batches'
    );
  const [target, select] = useState<Output | null>(null);
  const { canWrite } = usePermissions();
  const [line, setLine] = useState(''),
    [stage, setStage] = useState(params.get('queue') === 'held' ? 'Held' : '');
  const lines = [...new Set(query.data?.flatMap((b) => (b.plan ? [b.plan.line] : [])))].sort();
  const [limit, show] = useState(12);
  const rows = (query.data ?? []).filter(
    (b) =>
      (!line || b.plan?.line === line) &&
      (!stage || (stage === 'Held' ? b.isHeld : b.currentState === stage)) &&
      matches(
        term,
        b.batchNumber,
        b.productName,
        b.lotCode,
        b.sku,
        b.currentState,
        ...b.inputs.map((i) => i.lotCode)
      ) &&
      (filter === 'All batches' ||
        (filter === 'Waiting for lab' && b.currentState === 'Waiting_QC') ||
        (filter === 'In progress' &&
          ['In_Production', 'Rework_In_Progress'].includes(b.currentState)) ||
        (filter === 'Finished' &&
          b.producedQty > 0 &&
          !['Destroyed', 'Rework_In_Progress'].includes(b.currentState)) ||
        (filter === 'Released' &&
          b.currentState === 'Ready_For_Shipping' &&
          !b.isHeld &&
          (!b.expiryDate || b.expiryDate.slice(0, 10) > day())))
  );
  return (
    <section className="panel">
      <div className="toolbar">
        <Filter value={term} set={search} placeholder="Product, SKU, batch or lot" />
        {lines.length > 0 && (
          <select
            className="control"
            aria-label="Batch line"
            value={line}
            onChange={(e) => setLine(e.target.value)}
          >
            <option value="">All lines</option>
            {lines.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        )}
        <select
          className="control"
          aria-label="Batch stage"
          value={stage}
          onChange={(e) => {
            setStage(e.target.value);
            set('All batches');
          }}
        >
          <option value="">All stages</option>
          {[...new Set(query.data?.map((b) => b.currentState)), 'Held'].map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <Segments
          items={['All batches', 'In progress', 'Waiting for lab', 'Finished', 'Released']}
          active={filter}
          set={(s) => {
            set(s);
            setStage('');
          }}
        />
      </div>
      {query.data && (
        <div className="hint flex items-center gap-3">
          {rows.length.toLocaleString()} matching batches
          {(line || stage || term) && (
            <button
              className="text-link"
              onClick={() => {
                setLine('');
                setStage('');
                search('');
                set('All batches');
              }}
            >
              Reset filters
            </button>
          )}
        </div>
      )}
      <Feedback query={query} empty={!rows.length ? 'No batches match this view.' : ''} />
      {rows.slice(0, limit).map((b) => {
        const running = ['In_Production', 'Rework_In_Progress'].includes(b.currentState);
        const expired = !!b.expiryDate && b.expiryDate.slice(0, 10) <= day();
        const released = !expired && !b.isHeld && b.currentState === 'Ready_For_Shipping';
        return (
          <article className="record" key={b.id}>
            <div className="min-w-0 flex-1 basis-72">
              <div className="actions">
                <b>{b.productName}</b>
                <StatusBadge state={b.currentState} />
                {b.isHeld && <span className="flag danger">Hold</span>}
                {expired && <span className="flag danger">Expired</span>}
                {(b.isReworked || b.previouslyFailed) && (
                  <span className="flag danger">Previously rejected</span>
                )}
              </div>
              <small>
                {b.batchNumber} · {b.sku} · {stamp(b.createdAt)}
              </small>
              {b.plan && (
                <small>
                  {b.plan.line} · {b.plan.shift} · WO-{b.plan.id}
                </small>
              )}
              <p className="mt-2">
                {b.targetQty ?? b.issuedMaterialQty} {b.unit} {b.targetQty ? 'target' : 'issued'} ·{' '}
                {b.producedQty} produced · {b.packed} packed · {b.shipped} shipped
              </p>
              <p
                className={
                  b.isHeld || b.linePaused ? 'notice waiting mt-2' : 'text-sm text-teal-800 mt-2'
                }
              >
                {nextStep(b).join(' · ')}
              </p>
              <details open={params.get('batch') === b.batchNumber} className="mt-2">
                <summary className="text-link cursor-pointer">Inputs, balance &amp; tests</summary>
                <BatchJourney batch={b} compact />
              </details>
            </div>
            <div>
              {mode === 'stock' && (
                <>
                  <b>
                    {released ? Number((b.producedQty - b.shipped).toFixed(2)) : 0} {b.unit}{' '}
                    released
                  </b>
                  <small>
                    {Number(Math.max(0, b.packed - b.shipped).toFixed(2))} {b.unit} on pallets
                  </small>
                  {released && canWrite('dispatch') && (
                    <Link
                      className="text-link"
                      to={b.inputs.length || b.packed ? '/pallets?run=' + b.id : '/shipping'}
                    >
                      Pack / dispatch →
                    </Link>
                  )}
                </>
              )}
              {mode === 'production' && canWrite('production') && b.linePaused && (
                <Link
                  className="text-link"
                  to={b.plan ? '/planning?order=' + b.plan.id : '/planning'}
                >
                  Paused · Review line
                </Link>
              )}
              {mode === 'production' &&
                canWrite('production') &&
                running &&
                !b.linePaused &&
                !b.isHeld && (
                  <button className="secondary" onClick={() => select(b)}>
                    Finish Batch
                  </button>
                )}
              {mode === 'lab' && canWrite('tests') && b.currentState === 'Waiting_QC' && (
                <button className="primary" onClick={() => select(b)}>
                  Submit Result
                </button>
              )}
            </div>
          </article>
        );
      })}
      {rows.length > limit && (
        <button className="secondary m-4" onClick={() => show(limit + 24)}>
          Show more batches
        </button>
      )}
      {target &&
        (mode === 'lab' ? (
          <SubmitResultModal
            inspectionType="FinishedBatch"
            itemLabel={target.productName + ' · ' + target.batchNumber}
            batchId={target.id}
            onClose={() => select(null)}
          />
        ) : (
          <FinishBatchModal batch={target} onClose={() => select(null)} />
        ))}
    </section>
  );
}
