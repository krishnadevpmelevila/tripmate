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

    // ── Auth & secrets. Development/test fall back to fixed, clearly-labelled dev values;
    //    staging/production must provide real ones (see superRefine below).
    TOKEN_HASH_SECRET: z.string().min(32).optional(),
    DATA_ENCRYPTION_KEY: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'Must be 32 bytes, base64-encoded')
      .optional(),
    JWT_PRIVATE_KEY: z.string().includes('PRIVATE KEY').optional(),
    JWT_KEY_ID: z
      .string()
      .regex(/^[A-Za-z0-9._-]{1,64}$/)
      .default('dev'),
    /** JSON object {kid: publicKeyPem} of previous keys still accepted for verification during rotation. */
    JWT_PREVIOUS_PUBLIC_KEYS: z.string().optional(),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(180).default(60),

    // ── Messaging providers. "noop" sends nothing and is rejected when deployed.
    SMS_PROVIDER: z.enum(['noop', 'twilio']).default('noop'),
    TWILIO_ACCOUNT_SID: z.string().regex(/^AC[a-f0-9]{32}$/).optional(),
    TWILIO_AUTH_TOKEN: z.string().min(16).optional(),
    TWILIO_MESSAGING_SERVICE_SID: z.string().regex(/^MG[a-f0-9]{32}$/).optional(),
    EMAIL_PROVIDER: z.enum(['noop', 'smtp']).default('noop'),
    SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
    EMAIL_FROM: z.string().default('TripMate <no-reply@tripmate.local>'),

    // ── Object storage (S3 or S3-compatible).
    S3_REGION: z.string().default('ap-south-1'),
    S3_ENDPOINT: z.url().optional(),
    /** Endpoint written into presigned URLs when devices reach storage differently (e.g. LAN IP). */
    S3_PUBLIC_ENDPOINT: z.url().optional(),
    S3_FORCE_PATH_STYLE: bool.default(false),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_PRIVATE_BUCKET: z.string().min(3).default('tripmate-private-dev'),
    S3_AUTO_CREATE_BUCKET: bool.default(false),

    // Development-only sign-in shortcuts. Rejected outside development/test.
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
    if (deployed) {
      for (const key of ['TOKEN_HASH_SECRET', 'DATA_ENCRYPTION_KEY', 'JWT_PRIVATE_KEY'] as const) {
        if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'Required in staging/production' });
      }
      if (env.SMS_PROVIDER === 'noop') {
        ctx.addIssue({ code: 'custom', path: ['SMS_PROVIDER'], message: 'A real SMS provider is required in staging/production' });
      }
      if (env.EMAIL_PROVIDER === 'noop') {
        ctx.addIssue({ code: 'custom', path: ['EMAIL_PROVIDER'], message: 'A real email provider is required in staging/production' });
      }
      if (env.S3_AUTO_CREATE_BUCKET) {
        ctx.addIssue({ code: 'custom', path: ['S3_AUTO_CREATE_BUCKET'], message: 'Buckets are provisioned by infrastructure when deployed' });
      }
    }
    if (env.SMS_PROVIDER === 'twilio' && !(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_MESSAGING_SERVICE_SID)) {
      ctx.addIssue({ code: 'custom', path: ['SMS_PROVIDER'], message: 'twilio requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_MESSAGING_SERVICE_SID' });
    }
    if (env.EMAIL_PROVIDER === 'smtp' && !env.SMTP_URL) {
      ctx.addIssue({ code: 'custom', path: ['SMTP_URL'], message: 'Required when EMAIL_PROVIDER=smtp' });
    }
    if (env.JWT_PREVIOUS_PUBLIC_KEYS) {
      try {
        const parsed: unknown = JSON.parse(env.JWT_PREVIOUS_PUBLIC_KEYS);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
      } catch {
        ctx.addIssue({ code: 'custom', path: ['JWT_PREVIOUS_PUBLIC_KEYS'], message: 'Must be a JSON object of {kid: pem}' });
      }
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
    // Fixed development values: fine for local work, never valid when deployed (checked above).
    TOKEN_HASH_SECRET: env.TOKEN_HASH_SECRET ?? 'dev-only-token-hash-secret-do-not-use-in-production',
    DATA_ENCRYPTION_KEY: env.DATA_ENCRYPTION_KEY ?? Buffer.alloc(32, 7).toString('base64'),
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
