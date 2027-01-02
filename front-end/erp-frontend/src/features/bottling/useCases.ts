// Fetch recall history for authorized management roles.
import { useQuery } from '@tanstack/react-query';
import { apiClient, unwrap } from '@/lib/api-client';
import type { ApiResponse } from '@/lib/types/api';
export interface Target {
  id: number;
  reference: string;
  destination: string;
  quantity: number;
  unit: string;
  shippedAt: string;
  outcome?: string | null;
  reviewer?: string | null;
  reviewedAt?: string | null;
}
export interface Incident {
  id: number;
  rawMaterialId: number;
  lotCode: string;
  materialName: string;
  owner: string;
  openedAt: string;
  reason: string;
  closedAt?: string | null;
  closer?: string | null;
  resolution?: string | null;
  batches: string[];
  targets: Target[];
}
export function useCases(enabled = true) {
  return useQuery({
    queryKey: ['recalls'],
    queryFn: () => unwrap(apiClient.get<ApiResponse<Incident[]>>('/recalls')),
    enabled,
    staleTime: 0,
    refetchInterval: 30000,
  });
}
