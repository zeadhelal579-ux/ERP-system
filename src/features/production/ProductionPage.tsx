// Connect production demand to warehouse fulfillment and the run monitor.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { StartBatchModal } from './components/StartBatchModal';
import { OutputList } from '../operations/OutputList';
import { Stock } from '../operations/Stock';
import { Command } from '../operations/Command';
import { Segments } from '../operations/Controls';
export function ProductionPage() {
  const { hasRole, canWrite } = usePermissions();
  const [params] = useSearchParams();
  const [view, set] = useState(params.has('order') ? 'Materials & requests' : 'Batch monitor');
  const [dialog, open] = useState('');
  return (
    <div className="space-y-5">
      <header className="heading">
        <div>
          <h1>Production</h1>
          <p>Request approved materials, then start a batch from issued lots.</p>
        </div>
        {hasRole('ProductionManager') && (
          <div className="actions">
            <Link to="/planning" className="secondary">
              Plan a run
            </Link>
            {canWrite('schedule') && (
              <button className="secondary" onClick={() => open('product')}>
                Add product
              </button>
            )}
            {canWrite('production') && (
              <button className="primary" onClick={() => open('batch')}>
                <Plus size={16} />
                Start New Batch
              </button>
            )}
          </div>
        )}
      </header>
      <Segments items={['Batch monitor', 'Materials & requests']} active={view} set={set} />
      {view === 'Batch monitor' ? <OutputList mode="production" /> : <Stock production />}
      {dialog === 'product' && (
        <Command action={{ title: 'Add product' }} close={() => open('')} done={() => open('')} />
      )}
      {dialog === 'batch' && <StartBatchModal onClose={() => open('')} />}
    </div>
  );
}
