import { apiClient, unwrap } from '@/lib/api-client';
import type {
  ApiResponse,
  BatchSummary,
  ManagerDecisionRequest,
  ProductionBatch,
} from '@/lib/types/api';

export function fetchPendingApprovals() {
  return unwrap(apiClient.get<ApiResponse<BatchSummary[]>>('/manager/pending-approvals'));
}

export function makeDecision(input: ManagerDecisionRequest) {
  return unwrap(apiClient.post<ApiResponse<ProductionBatch>>('/manager/decision', input));
}
