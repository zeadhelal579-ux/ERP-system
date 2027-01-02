import { usePermissions } from '@/hooks/usePermissions';
import { useSearchParams } from 'react-router-dom';
import { BatchJourney } from '../work/BatchJourney';
import { day, useResource } from '../operations/api';
import { useState } from 'react';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { PageHeader } from '@/components/Spinner';
import type { BatchSummary } from '@/lib/types/api';
import { usePendingApprovals } from './hooks';
import { DecisionModal } from './components/DecisionModal';

export function ApprovalsPage() {
  const { data: batches, isLoading } = usePendingApprovals();
  const [decision, setDecision] = useState<{ batch: BatchSummary; approve: boolean } | null>(null);

  const [params, setParams] = useSearchParams();
  const code = params.get('batch');
  const output = useResource('output');
  const selected = output.data?.find((b) => b.batchNumber === code);
  const { canWrite } = usePermissions();
  const columns: DataTableColumn<BatchSummary>[] = [
    {
      header: 'Lab result',
      cell: (batch) => (
        <div>
          {batch.currentState === 'QC_Failed' ? 'Failed' : 'Passed'}
          {batch.isHeld && <span className="flag danger">Hold</span>}
          {batch.expiryDate && batch.expiryDate.slice(0, 10) <= day() && (
            <span className="flag danger">Expired</span>
          )}
          <small>{output.data?.find((b) => b.id === batch.id)?.tests[0]?.tester}</small>
        </div>
      ),
    },
    {
      header: 'Batch Number',
      cell: (b) => (
        <button className="text-link" onClick={() => setParams({ batch: b.batchNumber })}>
          {b.batchNumber}
        </button>
      ),
    },
    {
      header: 'Product',
      cell: (b) =>
        output.data?.find((row) => row.id === b.id)?.productName ?? `Product #${b.productId}`,
    },
    { header: 'Produced Qty', cell: (b) => b.producedQty.toLocaleString() },
    { header: 'Created Date', cell: (b) => new Date(b.createdAt).toLocaleString('en-US') },
    {
      header: 'Actions',
      cell: (b) =>
        !canWrite('release') ? (
          'View only'
        ) : (
          <div className="flex gap-2">
            <button
              onClick={() => setDecision({ batch: b, approve: true })}
              disabled={
                b.currentState === 'QC_Failed' ||
                b.isHeld ||
                !!(b.expiryDate && b.expiryDate.slice(0, 10) <= day())
              }
              className="rounded-md border border-brand-200 px-3 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
            >
              Approve
            </button>
            <button
              onClick={() => setDecision({ batch: b, approve: false })}
              className="rounded-md border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              Reject
            </button>
          </div>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Approvals"
        description="Batches with completed lab tests that need a quality decision."
      />

      {code && (
        <section className="panel p-4 mb-4">
          <header className="heading mb-3">
            <h2 className="font-bold">
              {selected?.productName} · {code}
            </h2>
            <button className="text-link" onClick={() => setParams({})}>
              All approvals
            </button>
          </header>
          {selected && <BatchJourney batch={selected} />}
        </section>
      )}
      <DataTable
        columns={columns}
        rows={batches?.filter((b) => !code || b.batchNumber === code) ?? []}
        keyField={(b) => b.id}
        isLoading={isLoading}
        emptyMessage="No batches waiting on your decision right now."
      />

      {decision && (
        <DecisionModal
          batch={decision.batch}
          approve={decision.approve}
          onClose={() => setDecision(null)}
        />
      )}
    </div>
  );
}
