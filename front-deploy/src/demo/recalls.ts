// Model source holds separately from manual batch holds in the in-memory walkthrough.
import type { Incident, Target } from '@/features/bottling/useCases';
import type { History } from '@/features/operations/api';
import type { UserRole } from '@/lib/types/api';
import { batches, materials, pallets } from './fixtures';
import { demoRoles } from './roles';

export const holds = new Set([2]);
const recalledRuns = new Map<number, string>();
export const cases: Incident[] = [];
export function sources(id: number) {
  if (!cases.length) return [] as string[];
  const run = recalledRuns.get(id);
  return cases.filter((c) => !c.closedAt && run && c.batches.includes(run)).map((c) => c.lotCode);
}
export const held = (id: number) => holds.has(id) || sources(id).length > 0;
export function related(lotId: number, ids: (number | undefined)[]) {
  return batches.filter(
    (b) => b.rawMaterialId === lotId || ids.includes(b.id) || (lotId === 1 && b.id <= 2)
  );
}
export function manage(
  path: string,
  payload: unknown,
  role: UserRole,
  journal: (id: number) => History,
  affected: (id: number) => (number | undefined)[],
  next: () => number
) {
  if (role !== 'QualityManager' && role !== 'SuperAdmin')
    throw new Error('Quality manager required.');
  const x = payload as { materialId: number; reason: string; note: string };
  const actor = demoRoles[role],
    now = new Date().toISOString();
  if (path === '/recalls') {
    const lot = materials.find((l) => l.id === x.materialId);
    if (!lot?.lotCode || lot.isRecalled || !x.reason.trim())
      throw new Error('Review the source lot and reason.');
    const runs = related(lot.id, affected(lot.id));
    for (const run of runs) recalledRuns.set(run.id, run.batchNumber);
    const targets: Target[] = journal(lot.id).sales.map((s) => ({
      id: next(),
      reference: 'Sale #' + s.id,
      destination: [s.customerCode, s.name, s.area].join(' · '),
      quantity: s.quantity,
      unit: lot.unit ?? 'kg',
      shippedAt: s.soldAt,
    }));
    for (const b of runs) {
      for (const p of pallets.filter((p) => p.batchId === b.id && p.state === 'Shipped')) {
        targets.push({
          id: next(),
          reference: b.batchNumber + ' / ' + p.code,
          destination: [p.customerCode, p.clientName, p.area].filter(Boolean).join(' · '),
          quantity: p.quantity,
          unit: b.outputUnit ?? materials.find((m) => m.id === b.rawMaterialId)?.unit ?? 'pcs',
          shippedAt: p.shippedAt ?? now,
        });
      }
    }
    lot.isRecalled = true;
    cases.unshift({
      id: next(),
      rawMaterialId: lot.id,
      materialName: lot.materialName,
      lotCode: lot.lotCode,
      reason: x.reason,
      openedAt: now,
      owner: actor,
      batches: runs.map((b) => b.batchNumber),
      targets,
    });
    return cases[0].id;
  }
  const [, , id, op, target] = path.split('/');
  const c = cases.find((i) => i.id === Number(id));
  if (!c || c.closedAt || !x.note.trim()) throw new Error('Check the case and enter a decision.');
  if (op === 'close') {
    if (c.targets.some((t) => !t.reviewedAt))
      throw new Error('Review all affected deliveries first.');
    c.closedAt = now;
    c.closer = actor;
    c.resolution = x.note;
    materials.find((m) => m.id === c.rawMaterialId)!.isRecalled = false;
  } else {
    const t = c.targets.find((t) => t.id === Number(target));
    if (!t || t.reviewedAt) throw new Error('Follow-up already recorded.');
    t.reviewer = actor;
    t.reviewedAt = now;
    t.outcome = x.note;
  }
  return c.id;
}
