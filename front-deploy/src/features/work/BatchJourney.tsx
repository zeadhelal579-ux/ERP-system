// Show the same production history and next responsible department on each batch screen.
import { Link } from 'react-router-dom';
import { usePermissions } from '@/hooks/usePermissions';
import { day, type Output } from '../operations/api';
import { Results } from '../operations/History';
import { Check, ChevronRight } from 'lucide-react';

import { nextStep } from './nextStep';
export function BatchJourney({ batch: b, compact = false }: { batch: Output; compact?: boolean }) {
  const { hasRole } = usePermissions(),
    [owner, task] = nextStep(b);
  const stock = hasRole('Storekeeper', 'GeneralManager'),
    lab = hasRole('LabTech', 'QualityManager', 'GeneralManager'),
    quality = hasRole('QualityManager', 'GeneralManager');
  const plan = b.plan;
  const steps = [
    ['Inputs', !!b.inputs.length || !!b.rawMaterialId],
    ['Production', !['In_Production', 'Rework_In_Progress'].includes(b.currentState)],
    ['Lab', b.tests.length > 0],
    ['Release', ['Ready_For_Shipping', 'Shipped'].includes(b.currentState)],
    ['Shipped', b.currentState === 'Shipped'],
  ] as const;
  return (
    <div className="space-y-3 text-sm">
      {!compact && (
        <p className={'notice ' + (b.isHeld || b.linePaused ? 'waiting' : '')}>
          <b>{owner}</b> · {task}
        </p>
      )}
      <div className="actions">
        {steps.map(([s, done], i) => (
          <span className="inline-flex items-center gap-1" key={s}>
            {i > 0 && <ChevronRight size={12} />}
            <span className={'flag ' + (done ? '' : 'muted')}>
              {done && <Check size={13} />}
              {s}
            </span>
          </span>
        ))}
      </div>
      {plan && (
        <div>
          <b>
            WO-{plan.id} · {plan.line} · {plan.shift}
          </b>
          <small>
            {plan.date} · {plan.name} v{plan.revision}
          </small>
          {hasRole('ProductionManager', 'Storekeeper', 'GeneralManager') && (
            <Link className="text-link" to={'/planning?order=' + plan.id}>
              View work order →
            </Link>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Produced', b.producedQty],
          ['Line scrap', b.scrapQty],
          ['Packed', b.packed],
          ['Shipped', b.shipped],
        ].map(([label, qty]) => (
          <div className="rounded-lg bg-slate-100 p-2" key={label}>
            <small>{label}</small>
            <b>
              {qty} {b.unit}
            </b>
          </div>
        ))}
      </div>
      <p>
        Expiry · {b.expiryDate?.slice(0, 10) ?? 'Set at finish'}{' '}
        {!b.targetQty && (
          <>
            {' '}
            · Returned {b.returnedMaterialQty} {b.unit}
          </>
        )}
      </p>
      <p className="font-semibold">Source lots</p>
      {(b.inputs.length
        ? b.inputs
        : [
            {
              id: 0,
              lotCode: b.lotCode,
              materialName: b.materialName,
              quantity: b.issuedMaterialQty,
              unit: b.unit,
              isRecalled: false,
            },
          ]
      ).map((i) => {
        const code = encodeURIComponent(i.lotCode ?? '');
        return (
          <div key={i.id} className="trail">
            <b>
              {i.materialName} · {i.quantity} {i.unit}
            </b>{' '}
            {i.isRecalled && <span className="flag danger">Recall</span>}
            <small>
              {i.id > 0 && 'Issue #' + i.id + ' · '}
              {i.lotCode}
            </small>
            {code && (
              <div className="actions">
                {stock && (
                  <Link to={'/inventory?lot=' + code} className="text-link">
                    Stock
                  </Link>
                )}
                {lab && (
                  <Link to={'/lab?lot=' + code} className="text-link">
                    Inspections
                  </Link>
                )}
                {quality && (
                  <Link to={'/recall?lot=' + code} className="text-link">
                    Trace lot
                  </Link>
                )}
              </div>
            )}
          </div>
        );
      })}
      <p className="font-semibold">Finished batch tests</p>
      {b.tests.length ? (
        <Results tests={b.tests} />
      ) : (
        <small>No finished product tests recorded.</small>
      )}
      <div className="actions">
        {lab && b.currentState === 'Waiting_QC' && (
          <Link className="text-link" to={'/lab?batch=' + encodeURIComponent(b.batchNumber)}>
            Open lab queue →
          </Link>
        )}
        {hasRole('QualityManager') && ['QC_Failed', 'QC_Passed'].includes(b.currentState) && (
          <Link className="text-link" to={'/approvals?batch=' + encodeURIComponent(b.batchNumber)}>
            Quality decision →
          </Link>
        )}
        {hasRole('Storekeeper') &&
          b.currentState === 'Ready_For_Shipping' &&
          !b.isHeld &&
          b.inputs.length > 0 &&
          (!b.expiryDate || b.expiryDate.slice(0, 10) > day()) && (
            <Link className="text-link" to={'/pallets?run=' + b.id}>
              Packing &amp; dispatch →
            </Link>
          )}
      </div>
    </div>
  );
}
