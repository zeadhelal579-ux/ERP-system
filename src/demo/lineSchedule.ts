// Rotate products across all filling lines without double-booking a shift or a live run.
import { day } from '@/features/operations/api';
import { shifts } from '@/features/planning/model';
import type { BatchState } from '@/lib/types/api';
import type { DemoWork } from './planning';

export const lines = 12;
export const skuCount = 72;
export const historyDays = 72;
export const dailySlots = lines * shifts.length;
export const historicalRuns = dailySlots * historyDays;
export const at = (offset: number, hour: number, minute = 0) =>
  day(offset) +
  'T' +
  String(hour).padStart(2, '0') +
  ':' +
  String(minute).padStart(2, '0') +
  ':00Z';
const current: DemoWork['status'][] = [
  'Running',
  'Running',
  'Paused',
  'Staged',
  'Running',
  'Finished',
  'Paused',
  'Staged',
  'Running',
  'Finished',
  'Planned',
  'Finished',
];
const recent: BatchState[] = [
  'Waiting_QC',
  'Ready_For_Shipping',
  'QC_Passed',
  'Waiting_QC',
  'QC_Failed',
  'QC_Passed',
  'Ready_For_Shipping',
  'Quarantine',
  'Ready_For_Shipping',
  'Rework_In_Progress',
  'Ready_For_Shipping',
  'QC_Failed',
  'Quarantine',
  'Ready_For_Shipping',
  'Shipped',
  'Destroyed',
  'Shipped',
  'Shipped',
];
const reasons = [
  'Carton changeover',
  'Nozzle inspection',
  'Label alignment',
  'Conveyor adjustment',
  'Closure delivery delayed',
  'Film reel replacement',
];
export interface Slot {
  order: DemoWork;
  recipeIndex: number;
  offset: number;
  start: number;
  state?: BatchState;
}
export function buildSchedule(): Slot[] {
  return Array.from({ length: historicalRuns + dailySlots * 4 }, (_, n) => {
    const offset = Math.floor(n / dailySlots) - historyDays;
    const line = n % lines,
      shift = Math.floor((n % dailySlots) / lines);
    const cycle = Math.floor(n / skuCount);
    const recipeIndex = (n * 13 + cycle * 5) % skuCount;
    const status: DemoWork['status'] =
      offset < 0
        ? 'Finished'
        : offset === 0 && shift === 0
          ? current[line]
          : offset === 0 && shift === 1
            ? 'Staged'
            : offset === 2 && shift === 2
              ? 'Cancelled'
              : 'Planned';
    const start = shift * 8;
    const id = 10000 + n;
    const order: DemoWork = {
      id,
      recipeId: 100 + recipeIndex,
      date: day(offset),
      line: 'FILL ' + String(line + 1).padStart(2, '0'),
      shift: shifts[shift],
      target: [800, 1200, 1600, 2000, 2400, 3200, 4000][(n + cycle + line) % 7],
      overhead: 380 + line * 17 + shift * 30 + (cycle % 5) * 22,
      status,
      version: '1',
      createdAt: at(Math.min(-1, offset - 3), 7),
      picks: [],
      stops: [],
    };
    if (status === 'Cancelled')
      order.cancellation = [
        'Customer changed delivery date',
        'Scheduled maintenance',
        'Revised demand forecast',
      ][line % 3];
    if (status === 'Planned' || status === 'Cancelled' || status === 'Staged')
      return { order, recipeIndex, offset, start };
    order.batchId = id;
    order.batchNumber = 'RUN-' + id;
    const active = status === 'Running' || status === 'Paused';
    const state: BatchState = active
      ? 'In_Production'
      : offset === 0
        ? line === 5
          ? 'Waiting_QC'
          : line === 9
            ? 'QC_Passed'
            : 'Ready_For_Shipping'
        : offset >= -6
          ? recent[((-offset - 1) * 3 + shift + line) % recent.length]
          : n % 61 === 17
            ? 'Destroyed'
            : offset >= -13 && n % 5 < 3
              ? 'Ready_For_Shipping'
              : 'Shipped';
    if (!active) order.finishedAt = offset === 0 ? at(0, 0) : at(offset, start + 4, 15 + line);
    if (status === 'Paused' || (offset < 0 && (n + cycle) % 11 === 0)) {
      order.stops.push({
        startedAt: offset === 0 ? at(0, 0) : at(offset, start + 2),
        endedAt: status === 'Paused' ? null : at(offset, start + 2, 8 + (n % 42)),
        reason: reasons[(cycle + line + shift) % reasons.length],
        resolution: status === 'Paused' ? null : 'Setup verified by shift lead',
      });
    }
    return { order, recipeIndex, offset, start, state };
  });
}
