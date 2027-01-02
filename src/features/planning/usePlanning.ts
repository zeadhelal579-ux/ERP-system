// Share the role-scoped shift board between management and production planning.
import { useQuery } from '@tanstack/react-query';
import { apiClient, unwrap } from '@/lib/api-client';
import type { ApiResponse } from '@/lib/types/api';
import { usePermissions } from '@/hooks/usePermissions';
import type { Board } from './model';
export function usePlanning() {
  const { role } = usePermissions();
  return useQuery({
    queryKey: ['planning', role],
    queryFn: ({ signal }) => unwrap(apiClient.get<ApiResponse<Board>>('/planning', { signal })),
    refetchInterval: 30000,
    staleTime: 0,
  });
}
