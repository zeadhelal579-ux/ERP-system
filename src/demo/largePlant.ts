// Connect each shift to its receipts, stock movements, inspections, pallets and branch sales.
import {
  day,
  type Customer,
  type Sale,
  type Inspection,
  type History,
  type Order,
} from '@/features/operations/api';
import { scale } from '@/features/planning/model';
import type { RawMaterial } from '@/lib/types/api';
import { products, materials, shipments, pallets, batches, scrap } from './fixtures';
import { addTrainingPlans, type Issue } from './planning';
type Receipt = {
  category: string;
  description: string;
  receivedAt: string;
  receiver: string;
  receivedQuantity: number;
};
type PlantData = {
  journal: (id: number) => History;
  tests: Map<number, Inspection[]>;
  customers: Customer[];
  sales: Sale[];
  issues: Issue[];
  orders: Order[];
  metadata: Map<number, Receipt>;
};
import { at, buildSchedule, historyDays, skuCount, type Slot } from './lineSchedule';
import { areas, branches, staff, recipesForPlant } from './assortment';
import { cases, holds, manage } from './recalls';
const groups = historyDays / 6;
const person = (n: number) => staff[Math.abs(n) % staff.length];
const defects = [
  'Label registration',
  'Seal integrity',
  'Date code readability',
  'Carton alignment',
  'Fill level variation',
];
export function populate({
  journal,
  tests,
  customers,
  sales,
  issues,
  orders,
  metadata,
}: PlantData) {
  let seq = 30000;
  const next = () => seq++;
  const recipes = recipesForPlant(),
    schedule = buildSchedule();
  customers.push(...branches);
  function inspect(testedAt: string, isPassed: boolean, resultDetails: string): Inspection {
    return {
      id: next(),
      tester: person(seq),
      testedAt,
      isPassed,
      resultDetails,
      notes: isPassed ? null : 'Hold for review',
    };
  }
  const lots = new Map<number, RawMaterial[]>();
  const groupFor = ({ offset, recipeIndex }: Slot) =>
    recipeIndex + skuCount * Math.min(groups, Math.floor((historyDays + offset) / 6));
  const allocated = new Map<number, Slot[]>();
  for (const slot of schedule) {
    if (!slot.state && slot.order.status !== 'Staged') continue;
    const key = groupFor(slot);
    const list = allocated.get(key) ?? [];
    list.push(slot);
    allocated.set(key, list);
  }
  for (const [i, recipe] of recipes.entries()) {
    products.push({
      id: recipe.productId,
      productName: recipe.productName,
      sku: 'QTR-' + recipe.productId,
    });
    for (let j = 0; j < groups + 2; j++) {
      const key = i + j * skuCount,
        sources: RawMaterial[] = [];
      lots.set(key, sources);
      const stock = j === groups,
        incoming = j > groups;
      const received = incoming ? -2 : stock ? -5 : -historyDays - 3 + j * 6;
      for (const [k, item] of recipe.items.entries()) {
        const id = 1000 + (i * (groups + 2) + j) * 3 + k,
          lotCode = 'RM-' + id,
          receiver = person(i + j + k);
        const supplierName =
          ['Delta Fruit', 'Nile Packaging', 'Cairo Closures'][k] +
          ' · ' +
          areas[(i + j) % areas.length];
        const direct = k === 0 && j < groups ? 10 + 5 * ((i + j) % 6) : 0;
        const waste = stock && (i + k) % 4 === 0 ? 5 + (id % 15) : 0;
        const reserve = stock ? (i % 5 === 0 ? 0.2 : 4 + (i % 8)) : incoming ? 3 + (i % 6) : 0;
        const request = stock && !k ? ['Pending', 'Issued', 'Rejected'][i % 3] : null;
        const receivedQuantity =
          (allocated.get(key) ?? []).reduce(
            (s, slot) => s + scale(item, recipe.output, slot.order.target),
            0
          ) +
          item.quantity * reserve +
          direct +
          waste +
          (request === 'Issued' ? 20 : 0);
        const scenario = incoming ? (i + 3 * k) % 10 : 10;
        const isQCApproved = scenario > 2;
        const expiryDate = day(
          scenario === 3
            ? -1
            : scenario === 4
              ? 6
              : scenario === 5
                ? 21
                : stock && i % 7 === 1
                  ? 4
                  : received + 180
        );
        const lot = {
          id,
          lotCode,
          materialName: item.materialName,
          supplierName,
          supplierLot: 'SUP-' + id,
          currentQuantity: receivedQuantity,
          unit: item.unit,
          physicalState: item.physicalState,
          isQCApproved,
          expiryDate,
        };
        materials.push(lot);
        sources.push(lot);
        metadata.set(id, {
          category: item.category,
          description: recipe.productName,
          receivedAt: at(received, 6),
          receiver,
          receivedQuantity,
        });
        const log = journal(id);
        if (scenario === 6)
          log.tests.push(inspect(at(received, 7), false, 'Supplier documents incomplete'));
        if (scenario !== 0)
          log.tests.unshift(
            inspect(
              at(received, 9),
              isQCApproved,
              scenario === 6
                ? 'Retest accepted after document review'
                : isQCApproved
                  ? 'Incoming check passed'
                  : k
                    ? 'Packaging dimensions outside tolerance'
                    : 'Supplier certificate mismatch'
            )
          );
        if (scenario === 3 && i % 2 === 0)
          log.tests.unshift(inspect(at(-1, 9), true, 'Retested · awaiting shelf life review'));
        if (scenario === 5) {
          const review = inspect(at(-1, 9), true, 'Shelf life review passed');
          log.tests.unshift(review);
          log.extensions.push({
            id: next(),
            previousExpiry: day(-1),
            newExpiry: expiryDate,
            reason: 'Supplier date correction',
            correctiveAction: 'Verified corrected certificate against delivery',
            approver: person(i),
            approvedAt: at(-1, 11),
            labResultId: review.id,
          });
        }
        const purchase = {
          kind: 'Purchase' as const,
          materialName: item.materialName,
          supplierName,
          quantity: receivedQuantity,
          unit: item.unit,
          reason: 'Scheduled replenishment',
          requester: person(i + j + 2),
        };
        orders.push({
          ...purchase,
          id: next(),
          status: 'Received',
          rawMaterialId: id,
          lotCode,
          requestedAt: at(received - 2, 8),
          closer: receiver,
          closedAt: at(received, 6),
          resolution: 'Receipt ' + lotCode,
        });
        if (incoming) {
          const cancelled = (i + k) % 4 === 0;
          orders.push({
            ...purchase,
            id: next(),
            status: cancelled ? 'Cancelled' : 'Pending',
            rawMaterialId: null,
            lotCode: null,
            requestedAt: at(-1, 8, i % 60),
            closer: cancelled ? receiver : null,
            closedAt: cancelled ? at(-1, 17) : null,
            resolution: cancelled ? 'Changed delivery window' : null,
          });
        }
        if (request) {
          const stockOrderId = next();
          orders.push({
            ...purchase,
            id: stockOrderId,
            kind: 'Production',
            status: request,
            quantity: 20,
            rawMaterialId: id,
            lotCode,
            requestedAt: at(-2, 11),
            reason: 'Trial run · ' + recipe.name,
            closer: request === 'Pending' ? null : receiver,
            closedAt: request === 'Pending' ? null : at(-1, 11),
            resolution:
              request === 'Pending'
                ? null
                : request === 'Issued'
                  ? 'Released for trial'
                  : 'Trial postponed',
          });
          if (request === 'Issued') {
            const issueId = next();
            issues.push({
              id: issueId,
              materialId: id,
              quantity: 20,
              lotCode,
              materialName: item.materialName,
              unit: item.unit,
            });
            log.issues.push({
              id: issueId,
              quantity: 20,
              stockOrderId,
              issuedAt: at(-1, 11),
              issuer: receiver,
              reason: 'Trial run',
              state: null,
              batchNumber: null,
              returned: 0,
            });
            lot.currentQuantity -= 20;
          }
        }
        if (waste) {
          const entry = {
            id: next(),
            quantity: waste,
            scrapReason: k ? 'Damaged in transit' : 'Receiving loss',
            finalDecision: i % 2 ? ('Pending' as const) : ('Destroyed' as const),
            createdAt: at(received, 11),
          };
          log.waste.push({ ...entry, recorder: receiver, reviewer: i % 2 ? null : person(i + 3) });
          scrap.push({ ...entry, referenceId: id, sourceType: 'RawMaterial' });
          lot.currentQuantity -= waste;
        }
        if (direct) {
          const buyer = branches[(i * groups + j) % branches.length],
            soldAt = at(received + 1, 10);
          const line = {
            id: next(),
            customerCode: buyer.code,
            name: buyer.name,
            area: buyer.area,
            quantity: direct,
            description: 'Bulk blend',
          };
          log.sales.push({ ...line, seller: receiver, soldAt });
          sales.push({
            ...line,
            kind: 'Material',
            reference: lotCode,
            item: item.materialName,
            unit: 'L',
            unitPrice: 22,
            total: direct * 22,
            date: soldAt,
            operator: receiver,
          });
          lot.currentQuantity -= direct;
        }
      }
    }
  }
  const releaseCount = new Map<string, number>();
  for (const slot of schedule) {
    const { order: w, state, offset, start, recipeIndex: i } = slot;
    if (!state && w.status !== 'Staged') continue;
    const recipe = recipes[i],
      sources = lots.get(groupFor(slot))!;
    const id = w.id,
      batchNumber = w.batchNumber!;
    for (const [k, item] of recipe.items.entries()) {
      const lot = sources[k],
        quantity = scale(item, recipe.output, w.target),
        issueId = next();
      const pick = {
        quantity,
        materialName: lot.materialName,
        lotCode: lot.lotCode!,
        unit: item.unit,
      };
      lot.currentQuantity -= quantity;
      issues.push({
        ...pick,
        id: issueId,
        workId: id,
        batchId: w.batchId ?? undefined,
        materialId: lot.id,
      });
      journal(lot.id).issues.unshift({
        id: issueId,
        issuer: person(id + k),
        issuedAt: at(offset - 1, 20),
        reason: 'WO-' + id,
        quantity,
        stockOrderId: null,
        batchNumber: batchNumber ?? null,
        state: state ?? 'Staged',
        returned: 0,
      });
      w.picks.push({
        ...pick,
        lotId: lot.id,
        issueId,
        isQCApproved: true,
        expiryDate: lot.expiryDate,
      });
    }
    if (!state) continue;
    const running = state === 'In_Production';
    const released = state === 'Shipped' || state === 'Ready_For_Shipping';
    const isReworked = state === 'Rework_In_Progress' || (released && id % 31 === 0);
    const scrapQty = running ? 0 : Math.floor((w.target * ((id * 13) % 35)) / 1000);
    const producedQty = running ? 0 : w.target - scrapQty;
    const stamp = (hours: number) => at(offset, offset === 0 ? 0 : start + hours);
    batches.push({
      id,
      batchNumber,
      productId: recipe.productId,
      rawMaterialId: sources[0].id,
      issuedMaterialQty: w.picks[0].quantity,
      outputUnit: 'pcs',
      targetQty: w.target,
      producedQty,
      returnedMaterialQty: 0,
      scrapQty,
      currentState: state,
      isReworked,
      expiryDate: running ? null : day(offset + 180),
      createdAt: stamp(0),
      linePaused: w.status === 'Paused',
    });
    if (running || state === 'Waiting_QC') continue;
    const failed = !released && state !== 'QC_Passed',
      defect = defects[id % defects.length];
    const results = [
      inspect(
        stamp(5),
        !failed && !isReworked,
        failed || isReworked ? defect : 'Fill and packaging accepted'
      ),
    ];
    if (released && isReworked)
      results.unshift(inspect(stamp(6), true, 'Reinspection accepted after rework'));
    tests.set(id, results);
    if (isReworked || state === 'Destroyed' || state === 'Quarantine')
      scrap.push({
        id: next(),
        sourceType: 'ManagerRejection',
        referenceId: id,
        quantity: producedQty,
        scrapReason: defect,
        finalDecision:
          state === 'Destroyed'
            ? 'Destroyed'
            : isReworked
              ? 'Reworked'
              : i % 2
                ? 'Pending'
                : 'Sent_To_Rework',
        createdAt: stamp(5),
      });
    if (!released) continue;
    const count = releaseCount.get(w.line) ?? 0;
    if (state !== 'Shipped') releaseCount.set(w.line, count + 1);
    const mode = state === 'Shipped' ? 5 : offset === 0 ? 1 : count % 5;
    if (mode === 0) continue;
    if (mode === 4) holds.add(id);
    const buyer = branches[(id + Math.floor(id / 360) * 11) % branches.length],
      truckPlates = 'CRO-' + (100 + (id % 47)),
      shippingDate = stamp(7);
    const pieces = 2 + ((id + i) % 3);
    if (mode === 3 || mode === 5)
      shipments.push({
        id: next(),
        batchId: id,
        batchNumber,
        clientName: buyer.name,
        driverName: person(id + 5),
        truckPlates,
        shippingDate,
      });
    for (let p = 0; p < (mode === 1 ? 1 : pieces); p++) {
      const shipped = mode === 5 || (mode === 3 && p === 0);
      const quantity =
        Math.floor((producedQty * (p + 1)) / pieces) - Math.floor((producedQty * p) / pieces);
      const pid = next(),
        code = 'PL-' + pid,
        unitPrice = 12 + (i % 17);
      pallets.push({
        id: pid,
        code,
        batchId: id,
        batchNumber,
        quantity,
        unit: 'pcs',
        state: shipped ? 'Shipped' : 'In_Stock',
        clientName: shipped ? buyer.name : null,
        customerCode: shipped ? buyer.code : null,
        area: shipped ? buyer.area : null,
        shippedAt: shipped ? shippingDate : null,
      });
      if (shipped)
        sales.push({
          id: pid,
          kind: 'Pallet',
          reference: batchNumber,
          item: recipe.productName,
          description: code + ' · ' + truckPlates,
          unit: 'pcs',
          quantity,
          unitPrice,
          total: quantity * unitPrice,
          customerCode: buyer.code,
          name: buyer.name,
          area: buyer.area,
          operator: person(id),
          date: shippingDate,
        });
    }
  }
  addTrainingPlans(
    recipes,
    schedule.map((s) => s.order)
  );
  seedRecalls(journal, issues, next);
  batches.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  orders.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  sales.sort((a, b) => b.date.localeCompare(a.date));
  shipments.sort((a, b) => b.shippingDate.localeCompare(a.shippingDate));
}
function seedRecalls(journal: PlantData['journal'], issues: Issue[], next: () => number) {
  const command = (path: string, payload: unknown) =>
    manage(
      path,
      payload,
      'QualityManager',
      journal,
      (id) => issues.filter((i) => i.materialId === id).map((i) => i.batchId),
      next
    );
  for (const [i, materialId] of [1042, 1127, 1358, 1550, 2198, 2293].entries()) {
    const reason = ['Supplier certificate review', 'Packaging code mismatch', 'Transport damage'][
      i % 3
    ];
    command('/recalls', { materialId, reason });
    const incident = cases[0];
    const review = i < 3 ? incident.targets.length : Math.floor(incident.targets.length / 2);
    for (const t of incident.targets.slice(0, review))
      command('/recalls/' + incident.id + '/targets/' + t.id, {
        note: 'Branch confirmed stock isolation',
      });
    if (i < 3)
      command('/recalls/' + incident.id + '/close', {
        note: 'All locations confirmed reconciliation',
      });
  }
}
