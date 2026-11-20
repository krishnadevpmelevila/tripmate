import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { AppConfig } from '../../config/app-config.js';

/**
 * Paths that must never reach logs: credentials, OTPs, tokens, identity documents.
 * Bodies are not logged at all; this list guards against accidental logging of objects.
 */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-refresh-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwordHash',
  '*.otp',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.totp',
  '*.totpSecret',
  '*.documentNumber',
  '*.aadhaar',
  '*.addressCiphertext',
];

const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

export function resolveRequestId(req: IncomingMessage, res: ServerResponse): string {
  const header = req.headers['x-request-id'];
  const id = typeof header === 'string' && REQUEST_ID.test(header) ? header : randomUUID();
  res.setHeader('x-request-id', id);
  return id;
}

/** Strips query strings: they can carry coordinates or other personal data. */
export function safeUrl(url: string | undefined): string | undefined {
  return url?.split('?')[0];
}

export function buildLoggerParams(config: AppConfig): Params {
  const pretty = config.isDevelopment && process.stdout.isTTY;
  return {
    pinoHttp: {
      level: config.get('LOG_LEVEL'),
      genReqId: resolveRequestId,
      redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
      autoLogging: { ignore: (req) => req.url?.startsWith('/api/health') ?? false },
      serializers: {
        req: (req: { id: string; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: safeUrl(req.url),
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      base: { service: 'tripmate-api', version: config.get('APP_VERSION') },
      ...(pretty ? { transport: { target: 'pino-pretty', options: { singleLine: true } } } : {}),
    },
  };
}
