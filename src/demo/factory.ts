// In-memory walkthrough of the plant commands, isolated from live API credentials.
import type { History, Lot, Order, Sale, Customer, Inspection } from '@/features/operations/api';
import { day } from '@/features/operations/api';
import { board, finishWork, plan, type Issue } from './planning';
import type { PhysicalState, UserRole } from '@/lib/types/api';
import { batches, materials, pallets, products, scrap } from './fixtures';
import { demoRoles } from './roles';

const now = () => new Date().toISOString();
const history = new Map<number, History>();
const tests = new Map<number, Inspection[]>();
const orders: Order[] = [];
const sales: Sale[] = [];
const issues: Issue[] = [];
import { holds, held, sources, cases, manage } from './recalls';
const customers: Customer[] = [
  { code: 'C-001', name: 'Delta Retail', area: 'Nasr City' },
  { code: 'C-002', name: 'Delta Retail', area: 'Giza' },
  { code: 'C-003', name: 'Cairo Wholesale', area: 'Maadi' },
];
let sequence = 1000000;
export function journal(id: number): History {
  const data = history.get(id) ?? { tests: [], extensions: [], issues: [], waste: [], sales: [] };
  history.set(id, data);
  return data;
}
const metadata = new Map<
  number,
  {
    category: string;
    description: string;
    receivedAt: string;
    receiver: string;
    receivedQuantity: number;
  }
>();
for (const m of materials) {
  const receivedAt = day(m.id - 80) + 'T08:00:00Z';
  m.expiryDate = day(m.id === 17 ? -1 : m.id === 8 ? 5 : 90 + m.id);
  metadata.set(m.id, {
    category: m.unit === 'pcs' ? 'Packaging' : 'Ingredient',
    description: m.unit === 'pcs' ? 'Packaging' : 'Ingredient',
    receivedAt,
    receiver: 'Demo storekeeper',
    receivedQuantity: m.currentQuantity,
  });
  const list = journal(m.id).tests;
  if (m.id === 11)
    list.push({
      id: sequence++,
      tester: 'Demo analyst',
      testedAt: receivedAt,
      isPassed: false,
      resultDetails: 'Sample rejected',
      notes: 'Retest required',
    });
  if (m.isQCApproved)
    list.unshift({
      id: sequence++,
      tester: 'Demo analyst',
      testedAt: day(m.id - 79) + 'T09:30:00Z',
      isPassed: true,
      resultDetails: 'Incoming specification met',
      notes: null,
    });
}
for (const batch of batches)
  batch.expiryDate = batch.currentState === 'In_Production' ? null : day(90);
import { largePlant } from './scenario';
import { populate } from './largePlant';
if (largePlant) populate({ journal, tests, customers, sales, issues, orders, metadata });
function catalog(): Lot[] {
  const available = new Set<string>();
  return materials.map((m) => {
    const meta = metadata.get(m.id);
    const results = journal(m.id).tests;
    const key = [m.materialName.toLowerCase(), m.unit, m.physicalState, meta?.category].join('/');
    const expired = m.expiryDate.slice(0, 10) <= day();
    const fifo =
      !m.isRecalled && !expired && m.isQCApproved && m.currentQuantity > 0 && !available.has(key);
    if (fifo) available.add(key);
    return {
      ...m,
      category: 'Ingredient',
      description: null,
      receivedAt: null,
      receiver: null,
      receivedQuantity: null,
      ...meta,
      unit: m.unit ?? 'kg',
      expired,
      fifo,
      previouslyFailed: results.some((t) => !t.isPassed),
      lastTest: results[0]?.testedAt ?? null,
    };
  });
}
function byBatch<T extends { batchId?: number }>(list: T[]) {
  const grouped = new Map<number, T[]>();
  for (const x of list)
    if (x.batchId) {
      const values = grouped.get(x.batchId) ?? [];
      values.push(x);
      grouped.set(x.batchId, values);
    }
  return grouped;
}
export function output() {
  const schedules = board();
  const scheduleById = new Map(schedules.orders.map((w) => [w.batchId, w]));
  const byLot = new Map(materials.map((m) => [m.id, m]));
  const packedByBatch = byBatch(pallets),
    inputsByBatch = byBatch(issues);
  return batches.map((b) => {
    const work = scheduleById.get(b.id);
    const recipe = schedules.recipes.find((r) => r.id === work?.recipeId);
    const product = products.find((p) => p.id === b.productId);
    const material = byLot.get(b.rawMaterialId);
    const packed = packedByBatch.get(b.id) ?? [];
    const inputs = inputsByBatch.get(b.id) ?? [];
    const inspections = tests.get(b.id) ?? [];
    const recallLots = sources(b.id);
    return {
      ...b,
      productName: product?.productName,
      sku: product?.sku,
      materialName: material?.materialName,
      lotCode: material?.lotCode,
      unit: b.outputUnit ?? material?.unit,
      isHeld: holds.has(b.id) || recallLots.length > 0,
      recallCount: recallLots.length,
      recallLots,
      plan:
        work && recipe
          ? {
              id: work.id,
              line: work.line,
              date: work.date,
              shift: work.shift,
              name: recipe.name,
              revision: recipe.revision,
            }
          : null,
      packed: packed.reduce((n, p) => n + p.quantity, 0),
      shipped: packed.reduce((n, p) => (p.state === 'Shipped' ? n + p.quantity : n), 0),
      inputs,
      tests: inspections,
      previouslyFailed: inspections.some((t) => !t.isPassed) || b.currentState === 'QC_Failed',
    };
  });
}
export function records(path: string, role: string) {
  switch (path) {
    case '/planning':
      return ['SuperAdmin', 'GeneralManager', 'Storekeeper', 'ProductionManager'].includes(role)
        ? board()
        : undefined;
    case '/recalls':
      return ['SuperAdmin', 'GeneralManager', 'QualityManager'].includes(role) ? cases : undefined;
    case '/operations/lots':
      return catalog().filter(
        (l) =>
          role !== 'ProductionManager' ||
          (!l.isRecalled && l.isQCApproved && !l.expired && l.currentQuantity > 0)
      );
    case '/operations/orders':
      return orders.filter((o) => role !== 'ProductionManager' || o.kind === 'Production');
    case '/operations/sales':
      return sales;
    case '/operations/customers':
      return customers;
    case '/operations/output':
      return output();
    case '/bottling/issues': {
      const eligible = new Set(
        catalog()
          .filter((l) => !l.isRecalled && !l.expired && l.isQCApproved)
          .map((l) => l.id)
      );
      return issues.filter((i) => !i.batchId && !i.workId && eligible.has(i.materialId));
    }
    case '/bottling/packable-batches':
      return output()
        .filter(
          (b) => b.currentState === 'Ready_For_Shipping' && !b.isHeld && b.packed < b.producedQty
        )
        .map((b) => ({ ...b, remaining: b.producedQty - b.packed }));
    case '/shipping/ready':
      return [];
    default:
      if (/^\/operations\/lots\/\d+$/.test(path)) {
        const id = Number(path.split('/')[3]);
        const result = journal(id);
        return {
          ...result,
          sales: role === 'LabTech' ? [] : result.sales,
          issues: result.issues.map((i) => {
            const run = batches.find((b) => b.batchNumber === i.batchNumber);
            return {
              ...i,
              state: run?.currentState ?? i.state,
              returned: run?.rawMaterialId === id ? run.returnedMaterialQty : i.returned,
            };
          }),
        };
      }
  }
}
function ensure(
  valid: unknown,
  message = 'Check stock, expiry and quality status.'
): asserts valid {
  if (!valid) throw new Error(message);
}
function amount(value: number) {
  ensure(
    value > 0 && Number.isFinite(value) && Number(value.toFixed(2)) === value,
    'Enter a positive amount with up to two decimals.'
  );
  return value;
}
function round(n: number) {
  return Math.round(n * 100) / 100;
}
interface Input {
  materialName: string;
  supplierName: string;
  supplierLot: string;
  category: string;
  physicalState: PhysicalState;
  reason: string;
  description: string;
  quantity: number;
  unit: string;
  expiryDate: string;
  orderId: number;
  rawMaterialId: number;
  quantityToIssue: number;
  wastedQuantity: number;
  name: string;
  area: string;
  code: string;
  customerCode: string;
  unitPrice: number;
  newExpiry: string;
  correctiveAction: string;
  productName: string;
  sku: string;
  batchId: number;
  isPassed: boolean;
  resultDetails: string;
  notes: string;
  productId: number;
  primaryIssueId: number;
  additionalIssueIds: number[];
  producedQty: number;
  returnedMaterialQty: number;
  approve: boolean;
  scrapEntryId: number;
  decision: string;
  palletCodes: string[];
  truckPlates: string;
}
export function apply(path: string, x: Input, role: UserRole) {
  if (path.startsWith('/recalls'))
    return manage(path, x, role, journal, affectedBatches, () => sequence++);
  if (path.startsWith('/planning/'))
    return plan(path, x, role, catalog(), issues, journal, () => sequence++);
  const actor = demoRoles[role];
  const id = Number(path.split('/')[3]);
  const lotId = x.rawMaterialId ?? id;
  const lot = materials.find((m) => m.id === lotId);
  const current = catalog().find((l) => l.id === lotId);
  const log = journal(lotId);
  const order = orders.find((o) => o.id === (x.orderId ?? id));
  const batch = batches.find((b) => b.id === (x.batchId ?? id));
  const customer = customers.find((c) => c.code === x.customerCode);
  const entry = scrap.find((e) => e.id === (x.scrapEntryId ?? id));
  const required =
    path.includes('extend') || path.startsWith('/manager') || path.includes('quality-decision')
      ? 'QualityManager'
      : path.startsWith('/lab')
        ? 'LabTech'
        : path.startsWith('/production') ||
            path === '/operations/requests' ||
            path === '/operations/products'
          ? 'ProductionManager'
          : path.startsWith('/scrap')
            ? 'GeneralManager'
            : 'Storekeeper';
  ensure(role === 'SuperAdmin' || role === required, 'This action belongs to ' + required);
  function close(status: string) {
    ensure(order?.status === 'Pending', 'Order already closed.');
    Object.assign(order, { status, closedAt: now(), closer: actor, resolution: x.reason ?? null });
  }
  function deduct(q: number) {
    ensure(
      lot &&
        current &&
        !current.isRecalled &&
        !current.expired &&
        amount(q) <= lot.currentQuantity &&
        (current.unit !== 'pcs' || Number.isInteger(q))
    );
    lot.currentQuantity = round(lot.currentQuantity - q);
  }
  if (path.endsWith('/close')) {
    close(order?.kind === 'Purchase' ? 'Cancelled' : 'Rejected');
    return id;
  }
  if (path.endsWith('/extend')) {
    ensure(
      lot &&
        current?.expired &&
        current.isQCApproved &&
        log.tests[0]?.testedAt.slice(0, 10) >= lot.expiryDate.slice(0, 10) &&
        x.newExpiry > day() &&
        x.reason &&
        x.correctiveAction
    );
    log.extensions.unshift({
      id: sequence++,
      previousExpiry: lot.expiryDate,
      newExpiry: x.newExpiry,
      approvedAt: now(),
      approver: actor,
      labResultId: log.tests[0].id,
      reason: x.reason,
      correctiveAction: x.correctiveAction,
    });
    lot.expiryDate = x.newExpiry;
    return id;
  }
  if (path.endsWith('/pallets')) {
    const run = output().find((b) => b.id === id);
    ensure(
      run &&
        run.currentState === 'Ready_For_Shipping' &&
        !run.isHeld &&
        (run.unit !== 'pcs' || Number.isInteger(x.quantity)) &&
        amount(x.quantity) <= round(run.producedQty - run.packed) &&
        !pallets.some((p) => p.code === x.code.toUpperCase()) &&
        /^[a-zA-Z0-9-]+$/.test(x.code)
    );
    const pallet = {
      id: sequence++,
      batchId: id,
      batchNumber: run.batchNumber,
      quantity: x.quantity,
      code: x.code.toUpperCase(),
      state: 'In_Stock',
      clientName: null,
      shippedAt: null,
    };
    pallets.push(pallet);
    return pallet;
  }
  switch (path) {
    case '/operations/products':
      ensure(!products.some((p) => p.sku === x.sku), 'SKU already exists.');
      products.push({ id: sequence++, productName: x.productName, sku: x.sku });
      return true;
    case '/operations/customers':
      ensure(
        !customers.some((c) => c.code === x.code.toUpperCase()),
        'Branch code already in use.'
      );
      customers.push({ code: x.code.toUpperCase(), name: x.name, area: x.area });
      return true;
    case '/operations/requests':
    case '/operations/purchases': {
      const internal = path.endsWith('requests');
      if (internal) ensure(current?.fifo && x.quantity <= current.currentQuantity);
      ensure(x.reason);
      orders.unshift({
        id: sequence++,
        kind: internal ? 'Production' : 'Purchase',
        status: 'Pending',
        rawMaterialId: x.rawMaterialId ?? null,
        lotCode: lot?.lotCode ?? null,
        materialName: lot?.materialName ?? x.materialName,
        supplierName: x.supplierName ?? null,
        unit: current?.unit ?? x.unit,
        quantity: amount(x.quantity),
        reason: x.reason,
        requester: actor,
        requestedAt: now(),
        closer: null,
        closedAt: null,
        resolution: null,
      });
      return orders[0].id;
    }
    case '/store/add-material': {
      ensure(x.expiryDate > day() && x.materialName && x.supplierName && amount(x.quantity));
      const newId = sequence++;
      const code = 'LOT-' + newId;
      if (x.orderId) {
        close('Received');
        Object.assign(order ?? {}, { lotCode: code, rawMaterialId: newId });
      }
      materials.push({
        id: newId,
        lotCode: code,
        materialName: x.materialName,
        supplierName: x.supplierName,
        supplierLot: x.supplierLot,
        physicalState: x.physicalState,
        currentQuantity: x.quantity,
        expiryDate: x.expiryDate,
        unit: x.unit,
        isQCApproved: false,
      });
      metadata.set(newId, {
        description: x.description,
        category: x.category,
        receivedAt: now(),
        receiver: actor,
        receivedQuantity: x.quantity,
      });
      return newId;
    }
    case '/store/issue-material': {
      ensure(lot && current?.fifo && x.reason);
      if (x.orderId)
        ensure(
          order?.status === 'Pending' &&
            order.quantity === x.quantityToIssue &&
            order.rawMaterialId === lot.id
        );
      deduct(x.quantityToIssue);
      if (x.orderId) close('Issued');
      const issueId = sequence++;
      issues.push({
        id: issueId,
        materialId: lot.id,
        quantity: x.quantityToIssue,
        lotCode: lot.lotCode ?? null,
        unit: current.unit,
        materialName: lot.materialName,
      });
      log.issues.unshift({
        id: issueId,
        quantity: x.quantityToIssue,
        issuedAt: now(),
        issuer: actor,
        stockOrderId: x.orderId ?? null,
        reason: x.reason,
        batchNumber: null,
        state: null,
        returned: 0,
      });
      return issueId;
    }
    case '/store/record-waste': {
      ensure(lot && x.reason);
      deduct(x.wastedQuantity);
      const waste = {
        id: sequence++,
        createdAt: now(),
        quantity: x.wastedQuantity,
        scrapReason: x.reason,
        finalDecision: 'Pending' as const,
      };
      log.waste.unshift({ ...waste, recorder: actor, reviewer: null });
      scrap.push({ ...waste, sourceType: 'RawMaterial', referenceId: lot.id });
      return true;
    }
    case '/operations/sales': {
      ensure(lot && current?.fifo && customer && amount(x.unitPrice) && x.description);
      deduct(x.quantity);
      const sale = {
        id: sequence++,
        quantity: x.quantity,
        customerCode: customer.code,
        name: customer.name,
        area: customer.area,
        description: x.description,
      };
      log.sales.unshift({ ...sale, seller: actor, soldAt: now() });
      sales.unshift({
        ...sale,
        reference: lot.lotCode ?? null,
        item: lot.materialName,
        kind: 'Material',
        unit: current.unit,
        unitPrice: x.unitPrice,
        total: round(x.unitPrice * x.quantity),
        operator: actor,
        date: now(),
      });
      return sale.id;
    }
    case '/lab/submit-result': {
      const result = {
        id: sequence++,
        tester: actor,
        testedAt: now(),
        isPassed: x.isPassed,
        resultDetails: x.resultDetails,
        notes: x.notes,
      };
      if (lot) {
        lot.isQCApproved = x.isPassed;
        log.tests.unshift(result);
      } else {
        ensure(batch?.currentState === 'Waiting_QC');
        batch.currentState = x.isPassed ? 'QC_Passed' : 'QC_Failed';
        tests.set(batch.id, [result, ...(tests.get(batch.id) ?? [])]);
      }
      return result;
    }
    case '/production/start-batch': {
      const ids = [x.primaryIssueId, ...x.additionalIssueIds];
      const selected = issues.filter((i) => ids.includes(i.id) && !i.batchId && !i.workId);
      const primary = selected.find((i) => i.id === x.primaryIssueId);
      ensure(
        primary &&
          selected.length === ids.length &&
          selected.every((i) =>
            catalog().some(
              (m) => m.id === i.materialId && !m.isRecalled && m.isQCApproved && !m.expired
            )
          )
      );
      const run = {
        id: sequence++,
        batchNumber: 'BATCH-' + sequence,
        productId: x.productId,
        rawMaterialId: primary.materialId,
        issuedMaterialQty: primary.quantity,
        producedQty: 0,
        returnedMaterialQty: 0,
        scrapQty: 0,
        currentState: 'In_Production' as const,
        isReworked: false,
        expiryDate: null,
        createdAt: now(),
      };
      batches.unshift(run);
      for (const i of selected) {
        i.batchId = run.id;
        Object.assign(journal(i.materialId).issues.find((r) => r.id === i.id) ?? {}, {
          batchNumber: run.batchNumber,
          state: run.currentState,
        });
      }
      return run;
    }
    case '/production/finish-batch': {
      ensure(
        batch &&
          !held(batch.id) &&
          x.expiryDate > day() &&
          ['In_Production', 'Rework_In_Progress'].includes(batch.currentState)
      );
      const available = batch.isReworked
        ? batch.producedQty
        : (batch.targetQty ?? batch.issuedMaterialQty);
      ensure(
        x.producedQty >= 0 &&
          x.returnedMaterialQty >= 0 &&
          (!batch.targetQty || x.returnedMaterialQty === 0) &&
          (batch.outputUnit !== 'pcs' || Number.isInteger(x.producedQty))
      );
      ensure(x.producedQty + x.returnedMaterialQty <= available);
      const source = materials.find((m) => m.id === batch.rawMaterialId);
      if (source && x.returnedMaterialQty) {
        ensure(source.isQCApproved && source.expiryDate.slice(0, 10) > day());
        source.currentQuantity = round(source.currentQuantity + x.returnedMaterialQty);
      }
      finishWork(batch.id);
      batch.currentState = 'Waiting_QC';
      batch.producedQty = x.producedQty;
      batch.returnedMaterialQty += x.returnedMaterialQty;
      batch.scrapQty += round(available - x.producedQty - x.returnedMaterialQty);
      batch.expiryDate = x.expiryDate;
      return batch;
    }
    case '/manager/decision':
      ensure(batch && (!x.approve || (batch.currentState === 'QC_Passed' && !held(batch.id))));
      batch.currentState = x.approve ? 'Ready_For_Shipping' : 'Quarantine';
      if (!x.approve)
        scrap.push({
          id: sequence++,
          quantity: batch.producedQty,
          referenceId: batch.id,
          sourceType: 'ManagerRejection',
          createdAt: now(),
          scrapReason: x.reason,
          finalDecision: 'Pending',
        });
      return batch;
    case '/scrap/quality-decision': {
      ensure(entry && entry.finalDecision === 'Pending');
      entry.finalDecision = x.decision === 'Destroy' ? 'Destroyed' : 'Sent_To_Rework';
      const target = batches.find((b) => b.id === entry.referenceId);
      if (entry.sourceType === 'RawMaterial')
        Object.assign(journal(entry.referenceId).waste.find((w) => w.id === entry.id) ?? {}, {
          finalDecision: entry.finalDecision,
          reviewer: actor,
        });
      else if (target && x.decision === 'Destroy') target.currentState = 'Destroyed';
      return entry;
    }
    case '/bottling/dispatch': {
      ensure(customer && amount(x.unitPrice));
      const selected = pallets.filter((p) => x.palletCodes.includes(p.code));
      ensure(
        selected.length === x.palletCodes.length &&
          selected.every(
            (p) =>
              p.state !== 'Shipped' &&
              !held(p.batchId) &&
              batches.some(
                (b) =>
                  b.id === p.batchId &&
                  b.currentState === 'Ready_For_Shipping' &&
                  (!b.expiryDate || b.expiryDate.slice(0, 10) > day())
              )
          )
      );
      for (const p of selected) {
        const run = output().find((b) => b.id === p.batchId);
        Object.assign(p, {
          state: 'Shipped',
          clientName: customer.name,
          customerCode: customer.code,
          area: customer.area,
          shippedAt: now(),
        });
        sales.unshift({
          id: p.id,
          kind: 'Pallet',
          reference: p.batchNumber,
          item: run?.productName ?? '',
          description: p.code + ' · ' + x.truckPlates,
          unit: run?.unit ?? 'pcs',
          quantity: p.quantity,
          unitPrice: x.unitPrice,
          total: round(p.quantity * x.unitPrice),
          customerCode: customer.code,
          name: customer.name,
          area: customer.area,
          operator: actor,
          date: now(),
        });
        const source = batches.find((b) => b.id === p.batchId);
        if (source && run && round(run.shipped + p.quantity) === run.producedQty)
          source.currentState = 'Shipped';
      }
      return selected;
    }
    default:
      if (path.startsWith('/scrap/approve-rework/')) {
        ensure(entry && entry.finalDecision === 'Sent_To_Rework');
        const source = batches.find((b) => b.id === entry.referenceId);
        ensure(source);
        entry.finalDecision = 'Reworked';
        source.currentState = 'Rework_In_Progress';
        source.isReworked = true;
        return source;
      }
      throw new Error('Use a connected workspace for this operation.');
  }
}
export function affectedBatches(id: number) {
  return issues.filter((i) => i.materialId === id).map((i) => i.batchId);
}
export function summary() {
  return {
    totalBatches: batches.length,
    inProductionCount: batches.filter((b) => b.currentState === 'In_Production').length,
    waitingQcCount: batches.filter((b) => b.currentState === 'Waiting_QC').length,
    pendingApprovalCount: batches.filter((b) => ['QC_Passed', 'QC_Failed'].includes(b.currentState))
      .length,
    shippedCount: batches.filter((b) => b.currentState === 'Shipped').length,
    quarantineCount: batches.filter((b) => b.currentState === 'Quarantine').length,
    totalScrapQty: batches.reduce((n, b) => n + b.scrapQty, 0),
    totalDestroyedQty: scrap
      .filter((e) => e.finalDecision === 'Destroyed')
      .reduce((n, e) => n + e.quantity, 0),
    totalReworkedBatches: batches.filter((b) => b.isReworked).length,
  };
}
