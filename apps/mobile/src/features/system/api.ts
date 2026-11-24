import { useQuery } from '@tanstack/react-query';
import type { HealthResponse, PublicCity } from '@tripmate/types';
import { apiFetch } from '@/lib/api/client';

export function useServiceHealth() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: ({ signal }) =>
      apiFetch<HealthResponse>('/api/health/ready', { signal, okStatuses: [503], auth: false }),
    refetchInterval: 30_000,
  });
}

export function useCities() {
  return useQuery({
    queryKey: ['cities'],
    queryFn: ({ signal }) => apiFetch<PublicCity[]>('/api/v1/cities', { signal, auth: false }),
    staleTime: 5 * 60_000,
  });
}
