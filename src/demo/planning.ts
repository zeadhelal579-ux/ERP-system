// Simulate the shift lifecycle with the same stock, history and finished batches as the demo plant.
import { day, type Lot, type History } from '@/features/operations/api';
import {
  key,
  requirements,
  round,
  type Board,
  type Work,
  type Recipe,
  type Picked,
} from '@/features/planning/model';
import type { MaterialIssue } from '@/features/bottling/api';
import { materials, batches, products } from './fixtures';
import { demoRoles } from './roles';
import type { UserRole } from '@/lib/types/api';

export type Issue = MaterialIssue & { batchId?: number; workId?: number };
type PickRecord = Picked & { issueId: number; lotId: number };
export type DemoWork = Omit<Work, 'picks'> & { picks: PickRecord[] };
type Input = Pick<Recipe, 'name' | 'productId' | 'output' | 'unit'> &
  Pick<Work, 'line' | 'shift' | 'date' | 'target' | 'overhead' | 'recipeId' | 'version'> & {
    reason: string;
    items: { lotId: number; quantity: number; unitCost: number }[];
  };
import { held } from './recalls';
const now = () => new Date().toISOString();
function requireValue(
  condition: unknown,
  msg = 'Review the order and refresh the schedule.'
): asserts condition {
  if (!condition) throw new Error(msg);
}
const recipes: Recipe[] = [
  {
    id: 1,
    productId: 2,
    productName: products[1].productName,
    name: 'Lemon 330',
    revision: 1,
    unit: 'pcs',
    output: 100,
    items: [
      {
        materialName: 'Lemon concentrate',
        category: 'Ingredient',
        unit: 'L',
        physicalState: 'Liquid',
        quantity: 2,
        unitCost: 65,
      },
      {
        materialName: 'PET preforms',
        category: 'Packaging',
        unit: 'pcs',
        physicalState: 'Solid',
        quantity: 100,
        unitCost: 1.5,
      },
      {
        materialName: 'PET bottle caps',
        category: 'Packaging',
        unit: 'pcs',
        physicalState: 'Solid',
        quantity: 100,
        unitCost: 0.35,
      },
    ],
  },
];
const orders: DemoWork[] = [
  {
    id: 1,
    recipeId: 1,
    date: day(),
    line: 'LINE 01',
    shift: 'Morning',
    target: 500,
    overhead: 120,
    status: 'Planned',
    version: '1',
    picks: [],
    stops: [],
  },
  {
    id: 2,
    recipeId: 1,
    date: day(1),
    line: 'LINE 02',
    shift: 'Evening',
    target: 8000,
    overhead: 800,
    status: 'Planned',
    version: '1',
    picks: [],
    stops: [],
  },
];
export function addTrainingPlans(extra: Recipe[], runs: DemoWork[]) {
  for (const order of orders) {
    order.line = order.line.replace('LINE ', 'FILL ');
    order.date = day(4);
  }
  recipes.push(...extra);
  orders.push(...runs);
}
export function board(): Board {
  const lots = new Map(materials.map((m) => [m.id, m]));
  const runs = new Map(batches.map((b) => [b.id, b]));
  return {
    recipes,
    orders: orders.map((w) => {
      const run = runs.get(w.batchId ?? -1);
      return {
        ...w,
        isHeld: run && held(run.id),
        produced: run?.producedQty,
        currentState: run?.currentState,
        picks: w.picks.map((p) => {
          const l = lots.get(p.lotId)!;
          return {
            ...p,
            isRecalled: l.isRecalled,
            isQCApproved: l.isQCApproved,
            expiryDate: l.expiryDate,
          };
        }),
      };
    }),
  };
}
export function finishWork(id: number) {
  const w = orders.find((w) => w.batchId === id);
  if (w && w.status !== 'Finished') {
    requireValue(w.status === 'Running', 'Resume production before finishing.');
    w.status = 'Finished';
    w.finishedAt = now();
    w.version = crypto.randomUUID();
  }
}
export function plan(
  path: string,
  payload: unknown,
  role: UserRole,
  lots: Lot[],
  issues: Issue[],
  journal: (id: number) => History,
  next: () => number
) {
  const x = payload as Input;
  const [, , route, id, op] = path.split('/');
  const store = op === 'stage' || op === 'reverse';
  requireValue(
    role === 'SuperAdmin' || role === (store ? 'Storekeeper' : 'ProductionManager'),
    'This action belongs to another role.'
  );
  if (route === 'recipes') {
    const product = products.find((p) => p.id === x.productId);
    requireValue(product && x.output > 0 && x.name.trim() && x.items.length);
    const items = x.items.map((i) => {
      const l = lots.find((l) => l.id === i.lotId);
      requireValue(l && i.quantity > 0 && i.unitCost >= 0);
      return {
        materialName: l.materialName,
        unit: l.unit,
        physicalState: l.physicalState,
        category: l.category,
        quantity: i.quantity,
        unitCost: i.unitCost,
      };
    });
    requireValue(new Set(items.map(key)).size === items.length);
    const recipe = {
      id: next(),
      name: x.name,
      output: x.output,
      productId: x.productId,
      unit: x.unit,
      items,
      productName: product.productName,
      revision: 1 + recipes.filter((r) => r.productId === x.productId).length,
    };
    recipes.unshift(recipe);
    return recipe.id;
  }
  if (!id) {
    const line = x.line.trim().replace(/\s+/g, ' ').toUpperCase();
    requireValue(
      x.date >= day() &&
        line &&
        x.target > 0 &&
        x.overhead >= 0 &&
        recipes.some((r) => r.id === x.recipeId)
    );
    requireValue(
      !orders.some(
        (w) =>
          w.line === line && w.date === x.date && w.shift === x.shift && w.status !== 'Cancelled'
      ),
      'This shift is taken.'
    );
    orders.unshift({
      id: next(),
      recipeId: x.recipeId,
      date: x.date,
      shift: x.shift,
      target: x.target,
      line,
      overhead: x.overhead,
      status: 'Planned',
      version: '1',
      picks: [],
      stops: [],
    });
    return orders[0].id;
  }
  const w = orders.find((o) => o.id === Number(id));
  requireValue(w && w.version === x.version);
  const r = recipes.find((r) => r.id === w.recipeId)!;
  if (!['stage', 'start'].includes(op))
    requireValue(x.reason?.trim(), 'Enter the reason for this change.');
  const active = w.picks.filter((p) => !p.reversedAt);
  const run = batches.find((b) => b.id === w.batchId);
  switch (op) {
    case 'stage': {
      requireValue(w.status === 'Planned');
      const needs = requirements(r, w.target, w.date, lots);
      requireValue(
        needs.every((n) => !n.missing),
        'Insufficient approved stock.'
      );
      for (const { lot, quantity } of needs.flatMap((n) => n.picks)) {
        const source = materials.find((m) => m.id === lot.id)!;
        source.currentQuantity = round(source.currentQuantity - quantity);
        const issueId = next(),
          lotCode = lot.lotCode ?? null;
        issues.push({
          id: issueId,
          materialId: lot.id,
          workId: w.id,
          materialName: lot.materialName,
          lotCode,
          unit: lot.unit,
          quantity,
        });
        w.picks.push({
          lotId: lot.id,
          issueId,
          lotCode,
          materialName: lot.materialName,
          unit: lot.unit,
          quantity,
          isQCApproved: true,
          expiryDate: lot.expiryDate,
        });
        journal(lot.id).issues.unshift({
          id: issueId,
          issuedAt: now(),
          issuer: demoRoles[role],
          reason: 'WO-' + w.id + ' · ' + r.name,
          quantity,
          stockOrderId: null,
          batchNumber: null,
          state: 'Staged',
          returned: 0,
        });
      }
      w.status = 'Staged';
      break;
    }
    case 'reverse':
      requireValue(w.status === 'Staged');
      for (const pick of active) {
        const source = materials.find((m) => m.id === pick.lotId)!;
        source.currentQuantity = round(source.currentQuantity + pick.quantity);
        pick.reversedAt = now();
        const entry = journal(pick.lotId).issues.find((i) => i.id === pick.issueId)!;
        entry.returned = pick.quantity;
        entry.state = 'Reversed';
        entry.reason += ' · ' + x.reason;
      }
      w.status = 'Planned';
      break;
    case 'cancel':
      requireValue(w.status === 'Planned');
      w.status = 'Cancelled';
      w.cancellation = x.reason;
      break;
    case 'start': {
      requireValue(
        w.status === 'Staged' &&
          w.date <= day() &&
          !orders.some((o) => o.line === w.line && ['Running', 'Paused'].includes(o.status))
      );
      requireValue(
        active.every((p) =>
          lots.some((l) => l.id === p.lotId && !l.isRecalled && l.isQCApproved && !l.expired)
        )
      );
      const batchId = next(),
        batchNumber = 'WO-' + String(w.id).padStart(6, '0');
      w.createdAt = now();
      w.batchId = batchId;
      w.batchNumber = batchNumber;
      w.status = 'Running';
      batches.unshift({
        id: batchId,
        batchNumber,
        productId: r.productId,
        rawMaterialId: active[0].lotId,
        issuedMaterialQty: active[0].quantity,
        targetQty: w.target,
        outputUnit: r.unit,
        producedQty: 0,
        returnedMaterialQty: 0,
        scrapQty: 0,
        currentState: 'In_Production',
        isReworked: false,
        expiryDate: null,
        createdAt: w.createdAt,
      });
      for (const p of active) {
        issues.find((i) => i.id === p.issueId)!.batchId = batchId;
        journal(p.lotId).issues.find((i) => i.id === p.issueId)!.batchNumber = batchNumber;
      }
      break;
    }
    case 'pause':
      requireValue(run && w.status === 'Running');
      run.linePaused = true;
      w.stops.unshift({ startedAt: now(), reason: x.reason });
      w.status = 'Paused';
      break;
    case 'resume':
      requireValue(run && !held(run.id) && w.status === 'Paused');
      run.linePaused = false;
      w.stops[0].endedAt = now();
      w.stops[0].resolution = x.reason;
      w.status = 'Running';
      break;
    default:
      throw new Error('Unknown planning action');
  }
  w.version = crypto.randomUUID();
  return w.id;
}
