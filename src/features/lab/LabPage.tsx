// Group every incoming lot by material and preserve all analyst decisions.
import { useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { usePermissions } from '@/hooks/usePermissions';
import { SubmitResultModal } from './components/SubmitResultModal';
import { matches, status, useResource, type Lot } from '../operations/api';
import { OutputList } from '../operations/OutputList';
import { Feedback, Filter, Segments } from '../operations/Controls';
import { LotHistory } from '../operations/History';
import { Command } from '../operations/Command';
export function LabPage() {
  const [params] = useSearchParams();
  const [tab, set] = useState(
    params.has('batch')
      ? 'Finished batches'
      : params.has('expired')
        ? 'Expiry review'
        : 'Material lots'
  );
  return (
    <div className="space-y-5">
      <header className="heading">
        <div>
          <h1>Lab / QC</h1>
          <p>Inspect receipts, review previous results and verify shelf life.</p>
        </div>
      </header>
      <Segments
        items={['Material lots', 'Finished batches', 'Expiry review']}
        active={tab}
        set={set}
      />
      {tab === 'Finished batches' ? (
        <OutputList mode="lab" />
      ) : (
        <Library key={tab} expired={tab === 'Expiry review'} />
      )}
    </div>
  );
}
function Library({ expired }: { expired: boolean }) {
  const query = useResource('lots');
  const { canWrite } = usePermissions();
  const [params] = useSearchParams();
  const [term, search] = useState(params.get('lot') ?? ''),
    [name, pick] = useState(''),
    [id, choose] = useState(Number(params.get('id'))),
    [dialog, open] = useState<{ kind: string; lot: Lot } | null>(null);
  const [pending, onlyPending] = useState(!expired && params.get('queue') === 'pending');
  const groups = new Map<string, Lot[]>();
  for (const lot of query.data ?? []) {
    if (
      (expired && status(lot) !== 'Expired') ||
      (pending && (lot.isQCApproved || lot.expired)) ||
      !matches(term, lot.materialName, lot.description, lot.lotCode, lot.supplierLot)
    )
      continue;
    const list = groups.get(lot.materialName) ?? [];
    list.push(lot);
    groups.set(lot.materialName, list);
  }
  const current = groups.get(name) ?? [...groups.values()][0] ?? [];
  const lot =
    current.find((m) => m.id === id) ?? current.find((m) => !m.isQCApproved) ?? current[0];
  const needsReview = lot && status(lot) === 'Expired';
  const eligible =
    lot?.isQCApproved && lot.lastTest && lot.lastTest.slice(0, 10) >= lot.expiryDate.slice(0, 10);
  return (
    <div className="panel">
      <div className="toolbar">
        <Filter value={term} set={search} placeholder="Material, description or lot" />
        {!expired && (
          <label className="actions">
            <input
              type="checkbox"
              checked={pending}
              onChange={(e) => onlyPending(e.target.checked)}
            />
            Awaiting lab or failed
          </label>
        )}
      </div>
      <Feedback query={query} empty={!lot ? 'No lots in this view.' : ''} />
      {lot && (
        <div className="grid lg:grid-cols-[minmax(200px,1fr)_2fr]">
          <div className="max-h-56 overflow-y-auto border-b p-3 lg:max-h-[65vh] lg:border-b-0 lg:border-r">
            {[...groups].map(([key, list]) => (
              <button
                key={key}
                className="group-choice"
                aria-pressed={key === lot.materialName}
                onClick={() => {
                  pick(key);
                  choose(0);
                }}
              >
                <b>{key}</b>
                <span>
                  {list.length} {list.length === 1 ? 'lot' : 'lots'} ·{' '}
                  {list.filter((m) => !m.isQCApproved).length} pending
                </span>
              </button>
            ))}
          </div>
          <div className="space-y-4 p-4 min-w-0">
            <label className="field">
              Select lot
              <select value={lot.id} onChange={(e) => choose(Number(e.target.value))}>
                {current.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.lotCode ?? m.id} · {m.currentQuantity} {m.unit} · {status(m)}
                  </option>
                ))}
              </select>
            </label>
            {needsReview && (
              <p className="notice waiting">
                {eligible
                  ? 'Retest passed. Awaiting quality extension.'
                  : 'Movement locked. A successful retest after expiry is required.'}
              </p>
            )}
            <div className="actions">
              {canWrite('tests') && (
                <button
                  className="primary"
                  onClick={() => {
                    pick(lot.materialName);
                    choose(lot.id);
                    open({ kind: 'test', lot });
                  }}
                >
                  {lot.lastTest ? 'Retest lot' : 'Submit Result'}
                </button>
              )}
              {canWrite('release') && needsReview && eligible && (
                <button
                  className="primary"
                  onClick={() => {
                    pick(lot.materialName);
                    choose(lot.id);
                    open({ kind: 'extend', lot });
                  }}
                >
                  Extend expiry
                </button>
              )}
            </div>
            <LotHistory lot={lot} />
          </div>
        </div>
      )}
      {dialog?.kind === 'extend' && (
        <Command
          action={{ title: 'Extend expiry', lot: dialog.lot }}
          close={() => open(null)}
          done={() => open(null)}
        />
      )}
      {dialog?.kind === 'test' && (
        <SubmitResultModal
          key={dialog.lot.id}
          inspectionType="IncomingMaterial"
          itemLabel={dialog.lot.materialName + ' · ' + dialog.lot.lotCode}
          rawMaterialId={dialog.lot.id}
          onClose={() => open(null)}
        />
      )}
    </div>
  );
}
