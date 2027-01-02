// Serves synthetic data in the browser without sending demo requests to a live API.
import { allowed } from '@/hooks/access';
import { preview, operation, staff } from './staff';
import { board } from './planning';
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import type { LoginResponse, PagedResult, Traceability } from '@/lib/types/api';
import type { RecallReport } from '@/features/bottling/api';
import { demoRoles, isDemoRole } from './roles';
import { batches, materials, pallets, products, scrap, shipments } from './fixtures';

function page<T>(items: T[], params: URLSearchParams): PagedResult<T> {
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = Math.max(1, Number(params.get('pageSize')) || 10);
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    totalCount: items.length,
    page,
    pageSize,
    totalPages: Math.ceil(items.length / pageSize),
  };
}

import { records, output, apply, journal, affectedBatches, summary } from './factory';

import { holds as heldBatches, held, sources, related } from './recalls';
function currentPallets() {
  const runs = new Map(batches.map((b) => [b.id, b]));
  return pallets.map((p) => {
    const b = runs.get(p.batchId);
    const unit = b?.outputUnit ?? materials.find((m) => m.id === b?.rawMaterialId)?.unit ?? 'pcs';
    return {
      ...p,
      unit,
      state:
        p.state === 'Shipped'
          ? 'Shipped'
          : held(p.batchId)
            ? 'Held'
            : b?.expiryDate && b.expiryDate.slice(0, 10) <= new Date().toISOString().slice(0, 10)
              ? 'Expired'
              : 'In_Stock',
    };
  });
}

function recall(code: string | null): RecallReport | undefined {
  const material = materials.find((entry) => entry.lotCode === code?.trim().toUpperCase());
  if (!material?.lotCode) return undefined;
  const affected = related(material.id, affectedBatches(material.id));
  const stock = currentPallets();
  return {
    directSales: journal(material.id).sales.map((s) => ({ ...s, code: s.customerCode })),
    materialId: material.id,
    lotCode: material.lotCode,
    supplierLot: material.supplierLot ?? null,
    materialName: material.materialName,
    supplierName: material.supplierName,
    unit: material.unit ?? 'kg',
    stockQuantity: material.currentQuantity,
    batches: affected.map((batch) => ({
      id: batch.id,
      batchNumber: batch.batchNumber,
      state: batch.currentState,
      isHeld: heldBatches.has(batch.id),
      recallCount: sources(batch.id).length,
      producedQuantity: batch.producedQty,
      legacyClient: null,
      legacyShippedAt: null,
      pallets: stock.filter((pallet) => pallet.batchId === batch.id),
    })),
  };
}

function trace(code: string): Traceability | undefined {
  const batch = batches.find((entry) => entry.batchNumber === code.toUpperCase());
  if (!batch) return undefined;
  const shipped = shipments.find((entry) => entry.batchId === batch.id);
  const waste = scrap.find(
    (entry) => entry.sourceType === 'ManagerRejection' && entry.referenceId === batch.id
  );
  const run = output().find((r) => r.id === batch.id);
  const plan = board();
  const order = plan.orders.find((o) => o.batchId === batch.id);
  const recipe = plan.recipes.find((r) => r.id === order?.recipeId);
  const destinations = pallets
    .filter((p) => p.batchId === batch.id && p.state === 'Shipped')
    .map((p) => [p.code, p.customerCode, p.clientName, p.area].filter(Boolean).join(' · '));

  const passed = ['QC_Passed', 'Ready_For_Shipping', 'Shipped'].includes(batch.currentState);
  return {
    ...batch,
    planSummary:
      order && recipe
        ? [
            'WO-' + order.id,
            order.date,
            order.shift,
            order.line,
            recipe.name + ' v' + recipe.revision,
            batch.producedQty + '/' + order.target + ' ' + recipe.unit,
            order.stops.length + ' stops',
          ].join(' · ')
        : null,
    batchId: batch.id,
    rawMaterialName:
      materials.find((item) => item.id === batch.rawMaterialId)?.materialName ?? null,
    createdByUser: 'Demo shift supervisor',
    inputs: run?.inputs.map((i) => [i.materialName, i.lotCode, i.quantity, i.unit].join(' · ')),
    labResultsSummary: run?.tests.length
      ? run.tests.map((t) =>
          [t.tester, t.testedAt, t.isPassed ? 'Passed' : 'Failed', t.resultDetails].join(' · ')
        )
      : passed
        ? ['Finished batch inspection passed']
        : batch.currentState === 'QC_Failed'
          ? ['Cap seal inspection failed']
          : [],
    managerDecisionSummary: waste
      ? 'Quality review recorded'
      : ['Ready_For_Shipping', 'Shipped'].includes(batch.currentState)
        ? 'Released by quality'
        : null,
    shippingSummary: destinations.length
      ? destinations.join(' / ')
      : shipped
        ? `Delivered to ${shipped.clientName}`
        : null,
    scrapSummary: waste?.scrapReason ?? null,
  };
}

function read(path: string, params: URLSearchParams): unknown {
  switch (path) {
    case '/store/materials':
      return page(materials, params);
    case '/store/materials/approved':
      return materials.filter((material) => material.isQCApproved);
    case '/production/batches':
      return page(batches, params);
    case '/lab/pending-materials':
      return materials.filter((material) => !material.isQCApproved);
    case '/lab/pending-batches':
      return batches.filter((batch) => batch.currentState === 'Waiting_QC');
    case '/manager/pending-approvals':
      return output().filter((batch) => ['QC_Passed', 'QC_Failed'].includes(batch.currentState));
    case '/scrap/pending':
      return scrap.filter((entry) => ['Pending', 'Sent_To_Rework'].includes(entry.finalDecision));
    case '/shipping/ready':
      return batches.filter(
        (batch) => batch.currentState === 'Ready_For_Shipping' && !held(batch.id)
      );
    case '/shipping/all':
      return page(shipments, params);
    case '/reports/dashboard-stats':
      return summary();
    case '/bottling/products':
      return products;
    case '/bottling/issues':
      return [];
    case '/bottling/packable-batches':
      return batches.filter(
        (batch) => batch.currentState === 'Ready_For_Shipping' && !held(batch.id)
      );
    case '/bottling/pallets':
      return currentPallets().filter((pallet) => pallet.state !== 'Shipped');
    case '/bottling/recall':
      return recall(params.get('lotCode'));
    default: {
      const prefix = '/reports/traceability/by-number/';
      return path.startsWith(prefix)
        ? trace(decodeURIComponent(path.slice(prefix.length)))
        : undefined;
    }
  }
}

function failure(
  config: InternalAxiosRequestConfig,
  status: number,
  errorCode: string,
  message: string
): never {
  throw new AxiosError(message, AxiosError.ERR_BAD_REQUEST, config, undefined, {
    config,
    status,
    statusText: message,
    headers: {},
    data: { success: false, data: null, errorCode, message },
  });
}

export const demoAdapter: AxiosAdapter = async (config) => {
  const path = config.url ?? '';
  const method = config.method?.toLowerCase();
  const token = String(config.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  const sample = preview(token);
  const currentRole = sample?.role ?? token;
  if (sample && method !== 'get' && path !== '/auth/login') {
    const scope = operation(path);
    if (
      !scope ||
      !isDemoRole(currentRole) ||
      !allowed({ role: currentRole, disabledWrites: sample.disabledWrites }, scope)
    )
      failure(config, 403, 'DEMO_FORBIDDEN', 'View only.');
  }
  let data: unknown;

  if (path === '/auth/login' && method === 'post') {
    const username: unknown = JSON.parse(
      typeof config.data === 'string' ? config.data : '{}'
    ).username;
    const employee = typeof username === 'string' ? preview(username) : undefined;
    const role = employee?.role ?? username;
    if (!isDemoRole(role)) failure(config, 400, 'DEMO_ROLE_REQUIRED', 'Choose a demo role.');
    data = {
      token: employee ? String(username) : role,
      userId: employee?.userId,
      disabledWrites: employee?.disabledWrites,
      fullName: employee?.fullName ?? demoRoles[role],
      role,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    } satisfies LoginResponse;
  } else if (
    path === '/employees' ||
    path === '/auth/register' ||
    /^\/employees\/\d+\/access$/.test(path)
  ) {
    if (currentRole !== 'SuperAdmin')
      failure(config, 403, 'DEMO_FORBIDDEN', 'Administrators only.');
    try {
      data = structuredClone(staff(path, method === 'post' ? JSON.parse(config.data) : undefined));
    } catch (error) {
      failure(config, 400, 'INVALID_ACCESS', String(error));
    }
  } else if (method === 'put' && /^\/bottling\/batches\/\d+\/hold$/.test(path)) {
    const role = currentRole;
    if (role !== 'QualityManager' && role !== 'SuperAdmin')
      failure(config, 403, 'DEMO_FORBIDDEN', 'Quality holds require a quality manager.');
    const id = Number(path.split('/')[3]);
    const batch = batches.find((entry) => entry.id === id);
    const input: unknown = JSON.parse(typeof config.data === 'string' ? config.data : '{}');
    if (!batch || batch.currentState === 'Shipped' || batch.currentState === 'Destroyed')
      failure(config, 409, 'BATCH_CLOSED', 'This batch is already closed.');
    if (
      !input ||
      typeof input !== 'object' ||
      !('isHeld' in input) ||
      typeof input.isHeld !== 'boolean' ||
      !('reason' in input) ||
      typeof input.reason !== 'string' ||
      !input.reason.trim()
    )
      failure(config, 400, 'HOLD_REASON_REQUIRED', 'Enter a quality decision reason.');
    if (!input.isHeld && sources(id).length)
      failure(config, 409, 'RECALL_OPEN', 'Review source recalls first.');
    if (input.isHeld) heldBatches.add(id);
    else heldBatches.delete(id);
    data = input.isHeld;
  } else if (method === 'get') {
    data = structuredClone(
      records(path, currentRole) ?? read(path, new URLSearchParams(config.params))
    );
    if (data === undefined)
      failure(
        config,
        404,
        'DEMO_NOT_FOUND',
        'No matching demo record. Try CAPS-DEMO or BATCH-DEMO-001.'
      );
  } else {
    if (!isDemoRole(currentRole)) failure(config, 403, 'ROLE_REQUIRED', 'Choose a role.');
    try {
      data = apply(path, JSON.parse(config.data || '{}'), currentRole);
    } catch (error) {
      failure(
        config,
        409,
        'DEMO_INVALID',
        error instanceof Error ? error.message : 'Check the selected record.'
      );
    }
  }

  return {
    config,
    status: 200,
    statusText: 'OK',
    headers: {},
    data: { success: true, data, errorCode: null, message: null },
  };
};
