import { useState } from 'react';
import { Filter } from '../operations/Controls';
import { matches } from '../operations/api';
import { usePermissions } from '@/hooks/usePermissions';
// Shows the packing and dispatch workstations alongside current pallets.
import { useSearchParams } from 'react-router-dom';
import { useResource } from '../operations/api';
import { BatchJourney } from '../work/BatchJourney';
import type { ReactElement } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getPallets } from './api';
import { PackPalletForm } from './PackPalletForm';
import { DispatchPalletForm } from './DispatchPalletForm';

export function PalletPage(): ReactElement {
  const [params, setParams] = useSearchParams();
  const { canWrite } = usePermissions();
  const run = params.get('run');
  const output = useResource('output');
  const batch = output.data?.find((b) => String(b.id) === run);
  const pallets = useQuery({ queryKey: ['pallets'], queryFn: getPallets, refetchInterval: 30000 });

  const [term, search] = useState(''),
    [limit, more] = useState(30);
  const queue = pallets.data?.filter(
    (p) => (!run || String(p.batchId) === run) && matches(term, p.code, p.batchNumber, p.state)
  );
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold text-gray-900">Pallets & dispatch</h1>
      {run && (
        <div className="panel p-4">
          <div className="heading">
            <b>
              {batch?.batchNumber} · {batch?.productName}
            </b>
            <button className="text-link" onClick={() => setParams({})}>
              All batches
            </button>
          </div>
          {batch && (
            <details className="mt-2">
              <summary className="text-link cursor-pointer">Batch details</summary>
              <BatchJourney batch={batch} />
            </details>
          )}
        </div>
      )}
      {canWrite('dispatch') && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <PackPalletForm />
          <DispatchPalletForm pallets={pallets.data ?? []} />
        </div>
      )}
      <Filter placeholder="Find pallet, batch or status" value={term} set={search} />
      <h2 className="font-semibold">Pallets awaiting dispatch · {queue?.length ?? 0}</h2>
      {pallets.isLoading && <p role="status">Loading pallets…</p>}
      {pallets.error && (
        <p role="alert" className="text-red-700">
          {pallets.error.message}
        </p>
      )}
      {queue?.length === 0 && (
        <p className="text-sm text-gray-600">No pallets in the dispatch queue.</p>
      )}
      <ul className="divide-y rounded-xl border bg-white">
        {queue?.slice(0, limit).map((pallet) => (
          <li className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm" key={pallet.id}>
            <span className="font-mono">{pallet.code}</span>
            <span>
              {pallet.batchNumber} · {pallet.quantity} {pallet.unit} ·{' '}
              {pallet.state.replace(/_/g, ' ')}
            </span>
          </li>
        ))}
      </ul>
      {(queue?.length ?? 0) > limit && (
        <button className="secondary" onClick={() => more(limit + 30)}>
          Show more pallets
        </button>
      )}
    </section>
  );
}
