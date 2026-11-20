import type { ApiErrorBody } from '@tripmate/types';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(
  /\/$/,
  '',
);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Non-2xx statuses whose JSON body is a valid result (e.g. 503 from the readiness probe). */
  okStatuses?: number[];
}

/** Typed fetch for the TripMate API. Errors always surface as ApiError with a user-safe message. */
export async function apiFetch<T>(path: string, opts: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, timeoutMs = 15_000, okStatuses = [] } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      "Can't reach TripMate. Check your connection and try again.",
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  const requestId = res.headers.get('x-request-id') ?? undefined;
  const json: unknown = await res.json().catch(() => undefined);

  if (res.ok || okStatuses.includes(res.status)) return json as T;

  const err = (json as ApiErrorBody | undefined)?.error;
  throw new ApiError(
    res.status,
    err?.code ?? 'HTTP_ERROR',
    err?.message ?? 'Something went wrong. Please try again.',
    err?.requestId ?? requestId,
    err?.details,
  );
}
