// Displays inspection evidence, traceable issues and extension decisions on a single lot.
import { Link } from 'react-router-dom';
import { usePermissions } from '@/hooks/usePermissions';
import { useResource, stamp, status, type Inspection, type Lot } from './api';
import { Feedback } from './Controls';
export function Results({ tests }: { tests: Inspection[] }) {
  return (
    <div className="space-y-2">
      {tests.map((t) => (
        <div key={t.id} className="trail">
          <b className={t.isPassed ? 'text-teal-800' : 'text-red-700'}>
            {t.isPassed ? 'Passed' : 'Failed'} · #{t.id}
          </b>{' '}
          by {t.tester} <small>{stamp(t.testedAt)}</small>
          <p>{t.resultDetails}</p>
          {t.notes && <p>{t.notes}</p>}
        </div>
      ))}
    </div>
  );
}
export function Flag({ lot }: { lot: Lot }) {
  const label = status(lot);
  return (
    <span
      className={
        'flag ' +
        (label === 'Recalled' || label === 'Expired' || lot.previouslyFailed
          ? 'danger'
          : label === 'Awaiting lab'
            ? 'waiting'
            : label === 'Depleted'
              ? 'muted'
              : '')
      }
    >
      {label}
      {lot.previouslyFailed && label === 'Expired' ? ' · Prior failure' : ''}
    </span>
  );
}
export function LotHistory({ lot }: { lot: Lot }) {
  const history = useResource(`lots/${lot.id}`);
  const data = history.data;
  const { hasRole } = usePermissions();
  const code = encodeURIComponent(lot.lotCode ?? '');
  return (
    <div className="space-y-3 text-sm break-words">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">{lot.materialName}</h2>
        <Flag lot={lot} />
      </div>
      <p className="font-mono text-xs">{lot.lotCode ?? '#' + lot.id}</p>
      <div className="notice space-y-1">
        <b>
          {lot.currentQuantity} {lot.unit} remaining · {lot.physicalState} · {lot.category}
        </b>
        <p>{lot.description}</p>
        <p>
          {lot.supplierName} · {lot.supplierLot ?? 'No supplier lot'}
        </p>
        <p>
          Received {lot.receivedQuantity ?? '—'} {lot.unit} · {lot.receiver ?? '—'} ·{' '}
          {stamp(lot.receivedAt)}
        </p>
        <p>Expiry {lot.expiryDate.slice(0, 10)}</p>
      </div>
      {lot.isRecalled && (
        <p className="notice danger">
          Quality recall in effect. A test result alone cannot release this lot.
        </p>
      )}
      {code && (
        <div className="actions">
          {hasRole('Storekeeper', 'GeneralManager') && (
            <Link to={'/inventory?lot=' + code} className="text-link">
              Stock record
            </Link>
          )}
          {hasRole('QualityManager', 'GeneralManager') && (
            <Link to={'/recall?lot=' + code} className="text-link">
              Trace &amp; recall
            </Link>
          )}
          {hasRole('QualityManager', 'GeneralManager', 'LabTech') && (
            <Link to={'/lab?lot=' + code} className="text-link">
              Lab record
            </Link>
          )}
        </div>
      )}
      <Feedback query={history} />
      {data && (
        <>
          {hasRole('Storekeeper', 'GeneralManager') && (
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Issued', data.issues.reduce((n, i) => n + i.quantity, 0)],
                ['Returned', data.issues.reduce((n, i) => n + i.returned, 0)],
                ['Sold', data.sales.reduce((n, i) => n + i.quantity, 0)],
                ['Scrap', data.waste.reduce((n, i) => n + i.quantity, 0)],
              ].map(([text, n]) => (
                <div key={text} className="rounded-lg bg-slate-50 px-3 py-2">
                  <small>{text}</small>
                  <b>
                    {Number(Number(n).toFixed(2))} {lot.unit}
                  </b>
                </div>
              ))}
            </div>
          )}
          <h3 className="font-semibold">Inspection history ({data.tests.length})</h3>
          {!data.tests.length && <p>No test recorded yet.</p>}
          <Results tests={data.tests} />
          {data.extensions.map((e) => (
            <div key={e.id} className="trail">
              <b>
                Extended by {e.approver} · test #{e.labResultId}
              </b>
              <small>{stamp(e.approvedAt)}</small>
              {e.previousExpiry.slice(0, 10)} → {e.newExpiry.slice(0, 10)}
              <p>Cause · {e.reason}</p>
              <p>Action · {e.correctiveAction}</p>
            </div>
          ))}
          {data.issues.map((i) => (
            <div key={i.id} className="trail">
              <b>
                Issue #{i.id} · {i.quantity} {lot.unit}
              </b>{' '}
              · {i.issuer}
              <small>{stamp(i.issuedAt)}</small>
              {i.stockOrderId && 'Request #' + i.stockOrderId + ' · '}
              {i.reason}
              <p>
                {i.batchNumber ??
                  (i.state === 'Reversed' ? 'Returned to stock' : 'Awaiting production')}{' '}
                · {i.state?.replace(/_/g, ' ')}{' '}
                {i.returned > 0 && ' · Returned ' + i.returned + ' ' + lot.unit}
              </p>
              {i.batchNumber && hasRole('Storekeeper', 'GeneralManager') && (
                <Link
                  className="text-link"
                  to={'/inventory?batch=' + encodeURIComponent(i.batchNumber)}
                >
                  View production batch →
                </Link>
              )}
            </div>
          ))}
          {data.waste.map((w) => (
            <div key={w.id} className="trail">
              <b>
                Scrap · {w.quantity} {lot.unit} · {w.finalDecision}
              </b>
              <small>
                {stamp(w.createdAt)} · {w.recorder} {w.reviewer && ' / ' + w.reviewer}
              </small>
              {w.scrapReason}
            </div>
          ))}
          {data.sales.map((s) => (
            <div key={s.id} className="trail">
              <b>
                Sold · {s.quantity} {lot.unit} · {s.customerCode}
              </b>
              <small>
                {stamp(s.soldAt)} · {s.seller}
              </small>
              {s.name} · {s.area} · {s.description}
              {hasRole('Storekeeper', 'GeneralManager') && (
                <div>
                  <Link
                    className="text-link"
                    to={'/sales?branch=' + encodeURIComponent(s.customerCode)}
                  >
                    Branch sales →
                  </Link>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
