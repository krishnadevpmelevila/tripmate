import { z } from 'zod';

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const csv = z.string().transform((v) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

/**
 * Every environment variable the API reads. The process refuses to start if this
 * does not parse. Documented in docs/ENVIRONMENT_VARIABLES.md.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    APP_VERSION: z.string().min(1).default('0.1.0'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    TRUST_PROXY: bool.default(false),

    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),

    CORS_ORIGINS: csv.default([]),
    OPENAPI_ENABLED: bool.optional(),
    SENTRY_DSN: z.url().optional(),

    // Used from Phase 3 (geo module). Validated now so production guards are in place.
    ROUTING_PROVIDER: z.enum(['google', 'dev-approx']).default('dev-approx'),
    GOOGLE_MAPS_API_KEY: z.string().min(10).optional(),

    // Development-only sign-in shortcuts (Phase 2). Rejected outside development/test.
    DEV_TEST_PHONES: csv.optional(),
    DEV_TEST_OTP: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  })
  .superRefine((env, ctx) => {
    const deployed = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
    if (env.ROUTING_PROVIDER === 'google' && !env.GOOGLE_MAPS_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_MAPS_API_KEY'],
        message: 'Required when ROUTING_PROVIDER=google',
      });
    }
    if (deployed && env.ROUTING_PROVIDER === 'dev-approx') {
      ctx.addIssue({
        code: 'custom',
        path: ['ROUTING_PROVIDER'],
        message:
          'dev-approx is an approximation for local development and cannot be used in staging/production',
      });
    }
    if (deployed && (env.DEV_TEST_PHONES?.length || env.DEV_TEST_OTP)) {
      ctx.addIssue({
        code: 'custom',
        path: ['DEV_TEST_OTP'],
        message: 'Development sign-in shortcuts are not allowed in staging/production',
      });
    }
    if (deployed && env.CORS_ORIGINS.includes('*')) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'Wildcard CORS is not allowed in staging/production',
      });
    }
  })
  .transform((env) => ({
    ...env,
    // API docs default to on locally and off when deployed, unless set explicitly.
    OPENAPI_ENABLED:
      env.OPENAPI_ENABLED ?? !(env.NODE_ENV === 'production' || env.NODE_ENV === 'staging'),
  }));

export type Env = z.output<typeof envSchema>;

export class EnvValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid environment configuration:\n  - ${issues.join('\n  - ')}`);
    this.name = 'EnvValidationError';
  }
}

/** Parses raw env; error messages name the variable but never echo its value. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  return result.data;
}
