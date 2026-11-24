import type { ApiErrorBody, AuthTokens } from '@tripmate/types';
import { endSession, tokens } from '../auth/session';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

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
  /** Send the access token (default true). */
  auth?: boolean;
}

async function send(path: string, opts: ApiRequestOptions, bearer: string | null): Promise<Response> {
  const { method = 'GET', body, signal, timeoutMs = 15_000 } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    return await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', "Can't reach TripMate. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function toError(res: Response): Promise<ApiError> {
  const json = (await res.json().catch(() => undefined)) as ApiErrorBody | undefined;
  const err = json?.error;
  return new ApiError(
    res.status,
    err?.code ?? 'HTTP_ERROR',
    err?.message ?? 'Something went wrong. Please try again.',
    err?.requestId ?? res.headers.get('x-request-id') ?? undefined,
    err?.details,
  );
}

/**
 * Exchanges the refresh token for new tokens. Single-flight: concurrent callers share one
 * request, because the server treats a reused refresh token as theft and ends the session.
 */
let refreshing: Promise<string | null> | null = null;
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const refreshToken = await tokens.refreshToken();
      if (!refreshToken) return null;
      const res = await send('/api/v1/auth/refresh', { method: 'POST', body: { refreshToken }, auth: false }, null);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) await endSession();
        return null;
      }
      const t = (await res.json()) as AuthTokens;
      await tokens.save(t);
      return t.accessToken;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Typed fetch for the TripMate API. Errors always surface as ApiError with a user-safe message. */
export async function apiFetch<T>(path: string, opts: ApiRequestOptions = {}): Promise<T> {
  const useAuth = opts.auth !== false;
  let bearer = useAuth ? (tokens.access ?? (await refreshAccessToken())) : null;
  let res = await send(path, opts, bearer);

  if (useAuth && res.status === 401) {
    bearer = await refreshAccessToken();
    if (!bearer) {
      await endSession();
      throw await toError(res);
    }
    res = await send(path, opts, bearer);
  }

  if (res.status === 204) return undefined as T;
  if (res.ok || opts.okStatuses?.includes(res.status)) return (await res.json().catch(() => undefined)) as T;
  throw await toError(res);
}
