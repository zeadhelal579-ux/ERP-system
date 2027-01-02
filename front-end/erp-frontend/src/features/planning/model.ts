// Shared recipe math, FIFO projections and schedule demand for both plant clients.
import { day, type Lot } from '../operations/api';
import type { BatchState } from '@/lib/types/api';
export type Material = Pick<Lot, 'materialName' | 'unit' | 'category' | 'physicalState'>;
export interface Item extends Material {
  quantity: number;
  unitCost: number;
}
export interface Recipe {
  id: number;
  productId: number;
  productName: string;
  name: string;
  revision: number;
  output: number;
  unit: string;
  items: Item[];
}
export interface Picked {
  isRecalled?: boolean;
  materialName: string;
  lotCode: string | null;
  quantity: number;
  unit: string;
  expiryDate: string;
  isQCApproved: boolean;
  reversedAt?: string | null;
}
export interface Work {
  isHeld?: boolean;
  id: number;
  date: string;
  line: string;
  shift: string;
  recipeId: number;
  target: number;
  overhead: number;
  version: string;
  status: 'Planned' | 'Staged' | 'Running' | 'Paused' | 'Finished' | 'Cancelled';
  batchId?: number | null;
  batchNumber?: string | null;
  createdAt?: string | null;
  finishedAt?: string | null;
  currentState?: BatchState | null;
  produced?: number | null;
  cancellation?: string | null;
  picks: Picked[];
  stops: {
    startedAt: string;
    endedAt?: string | null;
    reason: string;
    resolution?: string | null;
  }[];
}
export interface Board {
  recipes: Recipe[];
  orders: Work[];
}
export const shifts = ['Morning', 'Evening', 'Night'];
export function key(i: Material) {
  return JSON.stringify([i.materialName.toLowerCase(), i.unit, i.category, i.physicalState]);
}
export const money = (amount: number) =>
  amount.toLocaleString('en-EG', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + ' EGP';
export const round = (amount: number) => Number(amount.toFixed(2));
export function scale(item: Item, output: number, target: number) {
  if (!Number.isFinite(target) || target <= 0 || !output) return 0;
  const hundredths = (n: number) => BigInt(Math.round(n * 100));
  const step = item.unit === 'pcs' ? 100n : 1n;
  const denominator = hundredths(output) * step;
  return (
    Number(
      ((hundredths(item.quantity) * hundredths(target) + denominator - 1n) / denominator) * step
    ) / 100
  );
}
export function requirements(recipe: Recipe, target: number, date: string, lots: Lot[]) {
  return recipe.items.map((item) => {
    const required = scale(item, recipe.output, target);
    const name = item.materialName.toLowerCase(),
      expiryCutoff = date > day() ? date : day();
    const eligible = lots
      .filter(
        (l) =>
          l.unit === item.unit &&
          l.category === item.category &&
          l.physicalState === item.physicalState &&
          l.materialName.toLowerCase() === name &&
          !l.isRecalled &&
          l.isQCApproved &&
          l.currentQuantity > 0 &&
          l.expiryDate.slice(0, 10) > expiryCutoff
      )
      .sort((a, b) => a.id - b.id);
    const available = round(eligible.reduce((sum, l) => sum + l.currentQuantity, 0));
    let missing = required;
    const picks: { lot: Lot; quantity: number }[] = [];
    for (const lot of eligible) {
      if (!missing) break;
      const quantity = Math.min(missing, lot.currentQuantity);
      picks.push({ lot, quantity });
      missing = round(missing - quantity);
    }
    return { item, required, available, missing, picks, cost: required * item.unitCost };
  });
}
export function scheduleDemand(board: Board, lots: Lot[]) {
  const stock = lots.map((l) => ({ ...l }));
  const orders = board.orders
    .filter((o) => o.status === 'Planned')
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        shifts.indexOf(a.shift) - shifts.indexOf(b.shift) ||
        a.id - b.id
    );
  const totals = new Map<
    string,
    { item: Item; required: number; missing: number; firstShortage: string; orders: number[] }
  >();
  for (const order of orders) {
    const recipe = board.recipes.find((r) => r.id === order.recipeId);
    if (!recipe) continue;
    for (const row of requirements(recipe, order.target, order.date, stock)) {
      for (const pick of row.picks)
        pick.lot.currentQuantity = round(pick.lot.currentQuantity - pick.quantity);
      const k = key(row.item);
      const total = totals.get(k) ?? {
        item: row.item,
        required: 0,
        missing: 0,
        firstShortage: '',
        orders: [] as number[],
      };
      total.required = round(total.required + row.required);
      total.missing = round(total.missing + row.missing);
      if (row.missing && !total.firstShortage) total.firstShortage = order.date;
      total.orders.push(order.id);
      totals.set(k, total);
    }
  }
  return [...totals.values()].sort((a, b) => Number(!!b.missing) - Number(!!a.missing));
}

// SQL Server timestamps arrive without an offset. All plant events use UTC.
export function stoppedMinutes(w: Work, now = Date.now()) {
  const utc = (s: string) => Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(s) ? s : s + 'Z');
  return (
    w.stops.reduce(
      (s, t) => s + Math.max(0, (t.endedAt ? utc(t.endedAt) : now) - utc(t.startedAt)),
      0
    ) / 60000
  );
}
export function shiftSummary(board: Board, date: string, shift: string) {
  const totals = new Map<string, { target: number; produced: number; finishedTarget: number }>();
  let stops = 0,
    minutes = 0;
  const rows = board.orders
    .filter((w) => w.date === date && (!shift || w.shift === shift) && w.status !== 'Cancelled')
    .sort(
      (a, b) => shifts.indexOf(a.shift) - shifts.indexOf(b.shift) || a.line.localeCompare(b.line)
    );
  for (const w of rows) {
    const unit = board.recipes.find((r) => r.id === w.recipeId)?.unit;
    if (!unit) continue;
    const t = totals.get(unit) ?? { target: 0, produced: 0, finishedTarget: 0 };
    t.target = round(t.target + w.target);
    if (w.status === 'Finished') {
      t.produced = round(t.produced + (w.produced ?? 0));
      t.finishedTarget = round(t.finishedTarget + w.target);
    }
    totals.set(unit, t);
    stops += w.stops.length;
    minutes += stoppedMinutes(w);
  }
  return { rows, totals: [...totals.entries()], stops, minutes };
}
