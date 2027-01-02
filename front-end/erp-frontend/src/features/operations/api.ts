// Shared factory read models, role-aware cache keys and idempotent command retries.
import { useRef } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiClient, unwrap } from '@/lib/api-client';
import { usePermissions } from '@/hooks/usePermissions';
import type { ApiResponse, ProductionBatch, RawMaterial } from '@/lib/types/api';

export interface Lot extends RawMaterial {
  unit: string;
  category: string;
  description: string | null;
  expired: boolean;
  fifo: boolean;
  previouslyFailed: boolean;
  lastTest: string | null;
  receivedAt: string | null;
  receiver: string | null;
  receivedQuantity: number | null;
}
export interface Inspection {
  id: number;
  tester: string;
  testedAt: string;
  resultDetails: string;
  notes: string | null;
  isPassed: boolean;
}
export interface History {
  tests: Inspection[];
  extensions: {
    id: number;
    previousExpiry: string;
    newExpiry: string;
    reason: string;
    correctiveAction: string;
    approver: string;
    approvedAt: string;
    labResultId: number;
  }[];
  issues: {
    id: number;
    issuer: string;
    issuedAt: string;
    reason: string;
    quantity: number;
    stockOrderId: number | null;
    batchNumber: string | null;
    state: string | null;
    returned: number;
  }[];
  waste: {
    id: number;
    createdAt: string;
    quantity: number;
    scrapReason: string;
    finalDecision: string;
    recorder: string | null;
    reviewer: string | null;
  }[];
  sales: {
    id: number;
    soldAt: string;
    quantity: number;
    description: string;
    customerCode: string;
    name: string;
    area: string;
    seller: string;
  }[];
}
export interface Output extends ProductionBatch {
  recallCount?: number;
  recallLots?: string[];
  plan?: {
    id: number;
    line: string;
    shift: string;
    date: string;
    name: string;
    revision: number;
  } | null;
  productName: string;
  sku: string | null;
  materialName: string;
  lotCode: string | null;
  unit: string;
  packed: number;
  shipped: number;
  isHeld: boolean;
  previouslyFailed: boolean;
  tests: Inspection[];
  inputs: {
    id: number;
    isRecalled?: boolean;
    materialName: string;
    lotCode: string | null;
    unit: string;
    quantity: number;
  }[];
}
export interface Order {
  id: number;
  kind: 'Purchase' | 'Production';
  status: string;
  rawMaterialId: number | null;
  materialName: string;
  lotCode: string | null;
  supplierName: string | null;
  quantity: number;
  unit: string;
  reason: string;
  requester: string;
  requestedAt: string;
  closer: string | null;
  closedAt: string | null;
  resolution: string | null;
}
export interface Customer {
  code: string;
  name: string;
  area: string;
}
export interface Sale {
  kind: string;
  id: number;
  reference: string | null;
  item: string;
  description: string;
  customerCode: string | null;
  name: string;
  area: string | null;
  quantity: number;
  unit: string;
  unitPrice: number | null;
  total: number | null;
  date: string;
  operator: string;
}
interface Resources {
  lots: Lot[];
  orders: Order[];
  output: Output[];
  customers: Customer[];
  sales: Sale[];
  [key: `lots/${number}`]: History;
}
export function useResource<K extends keyof Resources>(path: K, enabled = true) {
  const { role } = usePermissions();
  return useQuery({
    queryKey: ['operations', role, path],
    enabled,
    queryFn: ({ signal }) =>
      unwrap(apiClient.get<ApiResponse<Resources[K]>>('/operations/' + path, { signal })),
    staleTime: 0,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
  });
}
export function useCommand(onSuccess: () => void) {
  const previous = useRef({ key: '', id: '' });
  return useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) => {
      const key = path + JSON.stringify(body);
      if (key !== previous.current.key) previous.current = { key, id: crypto.randomUUID() };
      return unwrap(
        apiClient.post<ApiResponse<unknown>>(path, { ...body, requestId: previous.current.id })
      );
    },
    onSuccess: async () => {
      previous.current = { key: '', id: '' };
      onSuccess();
    },
  });
}
export function matches(term: string, ...values: unknown[]) {
  return values.join(' ').toLowerCase().includes(term.trim().toLowerCase());
}
export function stamp(iso?: string | null) {
  if (!iso) return '—';
  return iso.slice(0, 16).replace('T', ' ') + ' UTC';
}
export function day(offset = 0) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}
export function status(lot: Lot) {
  if (lot.isRecalled) return 'Recalled';
  if (lot.expired || lot.expiryDate.slice(0, 10) <= day()) return 'Expired';
  if (!lot.isQCApproved) return lot.previouslyFailed ? 'Failed' : 'Awaiting lab';
  if (!lot.currentQuantity) return 'Depleted';
  return lot.previouslyFailed ? 'Passed on retest' : 'Approved';
}
export function usable(lot: Lot) {
  return (
    !lot.isRecalled &&
    lot.fifo &&
    lot.isQCApproved &&
    lot.currentQuantity > 0 &&
    status(lot) !== 'Expired'
  );
}
