// Build a role-scoped queue from current operational records, without creating duplicate tasks.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, Clock3, ShieldAlert, RefreshCw, Inbox } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { usePermissions } from '@/hooks/usePermissions';
import { apiClient, unwrap } from '@/lib/api-client';
import type { ApiResponse } from '@/lib/types/api';
import { day, matches, stamp, useResource } from '../operations/api';
import { Filter, Feedback } from '../operations/Controls';
import { fetchPendingScrapEntries } from '../quarantine/api';
import { useCases } from '../bottling/useCases';
import { requirements, type Board } from '../planning/model';
import { nextStep } from './nextStep';

type Task = {
  group: string;
  title: string;
  ref: string;
  detail: string;
  url: string;
  priority: 'Blocked' | 'Ready' | 'Upcoming';
};
export function MyWorkPage() {
  const { hasRole, role } = usePermissions();
  const store = hasRole('Storekeeper'),
    prod = hasRole('ProductionManager'),
    lab = hasRole('LabTech'),
    quality = hasRole('QualityManager'),
    manager = hasRole('GeneralManager');
  const [initial, setParams] = useSearchParams();
  const [params, update] = useState(initial),
    [limit, more] = useState(18);
  const term = params.get('q') ?? '',
    priority = params.get('priority') ?? 'All',
    group = params.get('group') ?? 'All departments';
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    update(next);
    setParams(next, { replace: true });
    more(18);
  }
  const lots = useResource('lots'),
    output = useResource('output'),
    orders = useResource('orders', store || prod || manager);
  const schedule = useQuery({
    queryKey: ['planning', role],
    queryFn: () => unwrap(apiClient.get<ApiResponse<Board>>('/planning')),
    enabled: store || prod || manager,
    refetchInterval: 30000,
    staleTime: 0,
  });
  const incidents = useCases(quality || manager);
  const waste = useQuery({
    queryKey: ['quarantine', 'pending'],
    queryFn: fetchPendingScrapEntries,
    enabled: quality || manager,
    refetchInterval: 30000,
    staleTime: 0,
  });
  const sources = [
    lots,
    output,
    ...(store || prod || manager ? [orders, schedule] : []),
    ...(quality || manager ? [incidents, waste] : []),
  ];
  const tasks: Task[] = [];
  function add(
    group: string,
    title: string,
    ref: string,
    detail: string,
    url: string,
    priority: Task['priority'] = 'Ready'
  ) {
    tasks.push({ group, title, ref, detail, url, priority });
  }
  for (const c of incidents.data ?? []) {
    if (!c.closedAt)
      add(
        'Quality',
        'Follow up recall · RC-' + c.id,
        c.materialName + ' · ' + c.lotCode,
        c.targets.filter((t) => !t.reviewedAt).length + ' deliveries pending · ' + c.reason,
        '/recall?lot=' + encodeURIComponent(c.lotCode),
        'Blocked'
      );
  }
  for (const l of lots.data ?? []) {
    const ref = l.materialName + ' · ' + (l.lotCode ?? '#' + l.id),
      detail = l.currentQuantity + ' ' + l.unit + ' · ' + l.supplierName;
    const q = 'lot=' + encodeURIComponent(l.lotCode ?? l.materialName) + '&id=' + l.id;
    if (l.isRecalled) {
      if (!quality && !manager && (store || lab))
        add(
          'Quality',
          'Recall in progress',
          ref,
          'Do not move this lot · Quality review required',
          (store ? '/inventory?' : '/lab?') + q,
          'Blocked'
        );
      continue;
    }
    if (l.expired && l.currentQuantity > 0) {
      const retested =
        l.isQCApproved && l.lastTest && l.lastTest.slice(0, 10) >= l.expiryDate.slice(0, 10);
      if ((retested && quality) || (!retested && lab) || manager)
        add(
          'Quality',
          retested ? 'Review shelf-life extension' : 'Review expired lot',
          ref,
          detail + ' · Expired ' + l.expiryDate.slice(0, 10),
          '/lab?expired=1&' + q,
          'Blocked'
        );
      else if (store)
        add(
          'Warehouse',
          'Expired stock · Await quality review',
          ref,
          detail,
          '/inventory?' + q,
          'Blocked'
        );
    } else if (!l.isQCApproved && (lab || manager))
      add(
        'Lab',
        l.previouslyFailed ? 'Review failed lot' : 'Inspect incoming lot',
        ref,
        detail + ' · Received ' + stamp(l.receivedAt),
        '/lab?' + q,
        l.previouslyFailed ? 'Blocked' : 'Ready'
      );
    else if (
      l.isQCApproved &&
      l.currentQuantity > 0 &&
      l.expiryDate.slice(0, 10) <= day(7) &&
      (store || manager)
    )
      add(
        'Warehouse',
        'Review near-expiry stock',
        ref,
        detail + ' · Expires ' + l.expiryDate.slice(0, 10),
        '/inventory?' + q,
        'Upcoming'
      );
  }
  for (const o of orders.data ?? []) {
    const supply = o.kind === 'Purchase';
    if (o.status === 'Pending' && (store || manager))
      add(
        'Warehouse',
        supply ? 'Receive supplier order' : 'Review production request',
        '#' + o.id + ' · ' + o.materialName,
        o.quantity + ' ' + o.unit + ' · ' + (o.supplierName ?? o.requester) + ' · ' + o.reason,
        '/inventory?order=' + o.id + '&kind=' + o.kind
      );
    if (prod && !supply && o.status === 'Rejected')
      add(
        'Production',
        'Review rejected request',
        '#' + o.id + ' · ' + o.materialName,
        o.resolution ?? o.reason,
        '/production?order=' + o.id + '&kind=Production',
        'Blocked'
      );
  }
  for (const w of schedule.data?.orders ?? []) {
    const recipe = schedule.data?.recipes.find((r) => r.id === w.recipeId);
    if (!recipe || ['Cancelled', 'Finished'].includes(w.status)) continue;
    const ref = 'WO-' + w.id + ' · ' + w.line + ' · ' + recipe.productName;
    const detail = w.date + ' · ' + w.shift + ' · ' + w.target + ' ' + recipe.unit,
      url = '/planning?order=' + w.id;
    if (w.status === 'Planned' && lots.data) {
      const missing = requirements(recipe, w.target, w.date, lots.data).filter((r) => r.missing);
      if (store || manager || missing.length)
        add(
          'Warehouse',
          missing.length ? 'Review input shortage' : 'Stage materials',
          ref,
          detail +
            (missing.length
              ? ' · ' +
                missing
                  .map((m) => m.item.materialName + ' −' + m.missing + ' ' + m.item.unit)
                  .join(', ')
              : ''),
          url,
          missing.length ? 'Blocked' : w.date > day() ? 'Upcoming' : 'Ready'
        );
    }
    if (w.status === 'Staged') {
      const blocked = w.picks.some(
        (p) =>
          !p.reversedAt && (p.isRecalled || !p.isQCApproved || p.expiryDate.slice(0, 10) <= day())
      );
      const busy = schedule.data?.orders.some(
        (s) => s.line === w.line && ['Running', 'Paused'].includes(s.status)
      );
      if (prod || manager || (store && blocked))
        add(
          blocked ? 'Warehouse' : 'Production',
          blocked ? 'Return blocked picks' : busy ? 'Line occupied' : 'Start scheduled run',
          ref,
          detail,
          url,
          blocked || busy ? 'Blocked' : w.date > day() ? 'Upcoming' : 'Ready'
        );
    }
    if (w.status === 'Paused' && (prod || manager))
      add(
        'Production',
        'Review stopped line',
        ref,
        detail + ' · ' + w.stops[0]?.reason,
        url,
        'Blocked'
      );
  }
  for (const b of output.data ?? []) {
    const ref = b.productName + ' · ' + b.batchNumber,
      code = encodeURIComponent(b.batchNumber);
    const detail =
      (b.targetQty ?? b.issuedMaterialQty) +
      ' ' +
      b.unit +
      ' · ' +
      (b.plan?.line ?? b.lotCode ?? 'Manual batch');
    if (['Destroyed', 'Shipped'].includes(b.currentState)) continue;
    if (b.isHeld) {
      const lot = b.recallLots?.[0] ?? b.lotCode;
      if ((quality || manager) && lot)
        add(
          'Quality',
          'Review held batch',
          ref,
          nextStep(b)[1],
          '/recall?lot=' + encodeURIComponent(lot),
          'Blocked'
        );
      else if (prod || store)
        add(
          'Quality',
          'Movement on hold',
          ref,
          nextStep(b)[1],
          (prod ? '/production?' : '/inventory?') + 'batch=' + code,
          'Blocked'
        );
      continue;
    }
    if (
      (prod || manager) &&
      !b.linePaused &&
      ['In_Production', 'Rework_In_Progress'].includes(b.currentState)
    )
      add('Production', nextStep(b)[1], ref, detail, '/production?batch=' + code);
    if ((lab || manager) && b.currentState === 'Waiting_QC')
      add(
        'Lab',
        'Test finished batch',
        ref,
        b.producedQty + ' ' + b.unit + ' · ' + stamp(b.createdAt),
        '/lab?batch=' + code
      );
    if ((quality || manager) && ['QC_Passed', 'QC_Failed'].includes(b.currentState))
      add(
        'Quality',
        'Review ' + (b.currentState === 'QC_Passed' ? 'passed' : 'failed') + ' test',
        ref,
        b.producedQty + ' ' + b.unit + ' · ' + (b.tests[0]?.tester ?? 'Lab'),
        (quality ? '/approvals?' : '/production?') + 'batch=' + code,
        b.currentState === 'QC_Failed' ? 'Blocked' : 'Ready'
      );
    if ((store || manager) && b.currentState === 'Ready_For_Shipping') {
      const expired = !!b.expiryDate && b.expiryDate.slice(0, 10) <= day();
      add(
        'Dispatch',
        nextStep(b)[1],
        ref,
        b.packed +
          ' ' +
          b.unit +
          ' packed · ' +
          b.shipped +
          ' shipped · Expires ' +
          (b.expiryDate?.slice(0, 10) ?? '—'),
        store && !expired && (b.inputs.length || b.packed)
          ? '/pallets?run=' + b.id
          : '/inventory?batch=' + code,
        expired ? 'Blocked' : 'Ready'
      );
    }
  }
  for (const s of waste.data ?? []) {
    const review = s.finalDecision === 'Pending';
    if ((review && quality) || (!review && manager))
      add(
        'Quality',
        review ? 'Resolve quarantine' : 'Review rework request',
        'Case #' + s.id + ' · ' + s.sourceType,
        s.scrapReason + ' · ' + stamp(s.createdAt),
        '/quarantine?entry=' + s.id,
        'Blocked'
      );
  }
  const groups = ['All departments', ...new Set(tasks.map((t) => t.group))];
  const labels = ['All', 'Blocked', 'Ready', 'Upcoming'];
  const icons = [Inbox, ShieldAlert, ClipboardCheck, Clock3];
  const rows = tasks
    .filter(
      (t) =>
        (priority === 'All' || t.priority === priority) &&
        (group === groups[0] || t.group === group) &&
        matches(term, t.title, t.detail, t.ref, t.group)
    )
    .sort((a, b) => labels.indexOf(a.priority) - labels.indexOf(b.priority));
  const loading = sources.some((q) => q.isLoading),
    failed = sources.some((q) => q.error);
  return (
    <div className="space-y-5">
      <header className="heading">
        <div>
          <h1>My work</h1>
          <p>Current handoffs and exceptions for your role · Refreshes every 30 seconds</p>
        </div>
        <button
          className="secondary"
          disabled={sources.some((q) => q.isFetching)}
          onClick={() => sources.forEach((q) => void q.refetch())}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </header>
      <div className="metrics">
        {labels.map((label, i) => {
          const Icon = icons[i];
          return (
            <button
              key={label}
              aria-pressed={priority === label}
              className={priority === label ? '!border-teal-700 ring-1 ring-teal-700' : ''}
              onClick={() => change('priority', label)}
            >
              <Icon size={19} />
              {label === 'All' ? 'All work' : label}
              <strong>
                {loading ? '…' : tasks.filter((t) => !i || t.priority === label).length}
              </strong>
            </button>
          );
        })}
      </div>
      {failed && (
        <p className="notice waiting">
          Some records could not be loaded. Counts may be incomplete.
        </p>
      )}
      {sources.map((q, i) => (q.error ? <Feedback key={i} query={q} /> : null))}
      <section className="panel">
        <div className="toolbar">
          <Filter
            value={term}
            set={(v) => change('q', v)}
            placeholder="Search product, lot, line or order"
          />
          <select
            className="control"
            aria-label="Department"
            value={group}
            onChange={(e) => change('group', e.target.value)}
          >
            {[...new Set([...groups, group])].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <button
            className="text-link"
            onClick={() => {
              update(new URLSearchParams());
              setParams({}, { replace: true });
              more(18);
            }}
          >
            Clear filters
          </button>
        </div>
        <div className="hint" role="status">
          {loading
            ? 'Checking departments…'
            : rows.length +
              ' matching items · ' +
              (role === 'GeneralManager'
                ? 'Includes department queues for review'
                : 'Open an item to see the current record')}
        </div>
        {!rows.length && !loading && !failed && (
          <p className="notice">No outstanding work matches this view.</p>
        )}
        {rows.slice(0, limit).map((t) => (
          <Link
            key={t.url + t.title + t.ref}
            to={t.url}
            state={{ queue: '/work?' + params.toString() }}
            className="record group"
          >
            <div className="flex-1 basis-56 min-w-0">
              <div className="actions">
                <span
                  className={
                    'flag ' +
                    (t.priority === 'Blocked'
                      ? 'danger'
                      : t.priority === 'Upcoming'
                        ? 'waiting'
                        : '')
                  }
                >
                  {t.priority}
                </span>
                <span className="font-medium text-slate-600">{t.group}</span>
              </div>
              <h2 className="mt-2 font-bold group-hover:text-teal-800">{t.title}</h2>
            </div>
            <div className="flex-1 min-w-0 basis-64">
              <b>{t.ref}</b>
              <small>{t.detail}</small>
            </div>
            <span className="text-link">
              Open <ArrowRight size={15} />
            </span>
          </Link>
        ))}
        {rows.length > limit && (
          <button className="secondary m-4" onClick={() => more(limit + 18)}>
            Show more
          </button>
        )}
      </section>
    </div>
  );
}
