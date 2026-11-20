import 'server-only';
import type { HealthResponse, PublicCity } from '@tripmate/types';

const API_URL = (process.env.TRIPMATE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function get<T>(path: string, okStatuses: number[] = []): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    const body = (await res.json().catch(() => null)) as
      T | { error?: { message?: string } } | null;
    if (res.ok || okStatuses.includes(res.status)) return { ok: true, data: body as T };
    const message = (body as { error?: { message?: string } } | null)?.error?.message;
    return { ok: false, error: message ?? `API responded with ${res.status}` };
  } catch {
    return { ok: false, error: `Can't reach the API at ${API_URL}` };
  }
}

export const getHealth = () => get<HealthResponse>('/api/health/ready', [503]);
export const getCities = () => get<PublicCity[]>('/api/v1/cities');
