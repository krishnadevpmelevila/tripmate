import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import type { ApiErrorBody } from '@tripmate/types';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';

const CODE_BY_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'UNPROCESSABLE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

/**
 * Error codes meaning the database is unreachable or saturated — a 503, not a bug.
 * Prisma codes, plus raw driver/socket codes the pg adapter passes through.
 */
const DB_UNAVAILABLE_CODES = new Set([
  'P1001',
  'P1002',
  'P1008',
  'P1017',
  'P2024',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P01', // admin_shutdown
  '57P03', // cannot_connect_now
  '53300', // too_many_connections
]);

function isDatabaseUnavailable(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { name?: string; code?: unknown };
  return (
    e.name === 'PrismaClientInitializationError' ||
    (e.name === 'PrismaClientKnownRequestError' &&
      typeof e.code === 'string' &&
      DB_UNAVAILABLE_CODES.has(e.code))
  );
}

/**
 * Converts every error into the standard `{ error: { code, message, requestId } }` envelope.
 * Unexpected errors are logged and reported, but their details never reach the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(AllExceptionsFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();
    const requestId = req.id;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ApiErrorBody = {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong. Please try again.',
        requestId,
      },
    };

    if (isDatabaseUnavailable(exception)) {
      status = HttpStatus.SERVICE_UNAVAILABLE;
      body = {
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'TripMate is temporarily unavailable. Please try again shortly.',
          requestId,
        },
      };
      res.setHeader('Retry-After', '5');
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();
      const payload =
        typeof response === 'object' && response !== null
          ? (response as Record<string, unknown>)
          : {};
      const rawMessage =
        payload['message'] ?? (typeof response === 'string' ? response : exception.message);
      const isValidation = status === 400 && Array.isArray(rawMessage);
      body = {
        error: {
          code:
            (typeof payload['code'] === 'string' && payload['code']) ||
            (isValidation ? 'VALIDATION_FAILED' : (CODE_BY_STATUS[status] ?? 'HTTP_ERROR')),
          message: isValidation
            ? 'Some fields are invalid.'
            : typeof rawMessage === 'string'
              ? rawMessage
              : exception.message,
          requestId,
          ...(isValidation
            ? { details: rawMessage }
            : payload['details']
              ? { details: payload['details'] }
              : {}),
        },
      };
    }

    if (status >= 500) {
      this.logger.error({ err: exception, requestId }, 'Unhandled error');
      Sentry.captureException(exception);
    }

    res.status(status).json(body);
  }
}
