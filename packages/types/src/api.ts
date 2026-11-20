/** Standard error envelope returned by every API error response. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}

export interface Paginated<T> {
  items: T[];
  nextCursor: string | null;
}

export type HealthStatus = 'ok' | 'degraded' | 'down';

export interface HealthResponse {
  status: HealthStatus;
  version: string;
  uptimeSeconds: number;
  checks: Record<string, { status: HealthStatus; latencyMs?: number; message?: string }>;
}

export interface LatLng {
  lat: number;
  lng: number;
}
