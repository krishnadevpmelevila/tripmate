// Loaded before anything else so Sentry can instrument modules. No-op without SENTRY_DSN.
import * as Sentry from '@sentry/nestjs';

if (process.env['SENTRY_DSN']) {
  Sentry.init({
    dsn: process.env['SENTRY_DSN'],
    environment: process.env['NODE_ENV'] ?? 'development',
    release: process.env['APP_VERSION'],
    // Bodies can hold OTPs or documents and query strings can hold coordinates: collect none of them.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: { allow: ['user-agent', 'content-type', 'x-request-id'] },
        response: false,
      },
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0.1,
  });
}
