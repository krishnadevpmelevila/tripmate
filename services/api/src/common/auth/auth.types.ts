import type { Request } from 'express';

/** The authenticated principal attached to a request by JwtAuthGuard. */
export interface AuthUser {
  userId: string;
  /** Stable id of the device session (refresh-token family). */
  sessionId: string;
}

export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export type AuthedRequest = Request & { user?: AuthUser; id?: string };

export function requestContext(req: AuthedRequest): RequestContext {
  const ua = req.headers['user-agent'];
  return {
    ip: req.ip ?? null,
    userAgent: typeof ua === 'string' ? ua.slice(0, 512) : null,
    requestId: typeof req.id === 'string' ? req.id : null,
  };
}
