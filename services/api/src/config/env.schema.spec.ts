import { EnvValidationError, parseEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgresql://tripmate:secret@localhost:5432/tripmate',
  REDIS_URL: 'redis://localhost:6379',
};

describe('parseEnv', () => {
  it('applies development defaults', () => {
    const env = parseEnv(base);
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.CORS_ORIGINS).toEqual([]);
    expect(env.OPENAPI_ENABLED).toBe(true);
    expect(env.ROUTING_PROVIDER).toBe('dev-approx');
    expect(env.TOKEN_HASH_SECRET).toMatch(/^dev-only/);
    expect(Buffer.from(env.DATA_ENCRYPTION_KEY, 'base64')).toHaveLength(32);
  });

  it('requires complete Twilio settings when Twilio is selected', () => {
    expect(() => parseEnv({ ...base, SMS_PROVIDER: 'twilio' })).toThrow(/TWILIO_ACCOUNT_SID/);
  });

  it('parses lists and booleans', () => {
    const env = parseEnv({
      ...base,
      CORS_ORIGINS: 'http://localhost:3001, http://localhost:3002',
      TRUST_PROXY: 'true',
    });
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3001', 'http://localhost:3002']);
    expect(env.TRUST_PROXY).toBe(true);
  });

  it('requires database and redis URLs with the right scheme', () => {
    expect(() => parseEnv({})).toThrow(EnvValidationError);
    expect(() => parseEnv({ ...base, DATABASE_URL: 'mysql://localhost/x' })).toThrow(
      /DATABASE_URL/,
    );
    expect(() => parseEnv({ ...base, REDIS_URL: 'http://localhost' })).toThrow(/REDIS_URL/);
  });

  it('never echoes secret values in errors', () => {
    try {
      parseEnv({ ...base, DATABASE_URL: 'not a url with p4ssw0rd' });
      expect.unreachable();
    } catch (err) {
      expect(String(err)).not.toContain('p4ssw0rd');
    }
  });

  describe('production guards', () => {
    const prod = {
      ...base,
      NODE_ENV: 'production',
      ROUTING_PROVIDER: 'google',
      GOOGLE_MAPS_API_KEY: 'AIzaTestKey123456',
      TOKEN_HASH_SECRET: 'x'.repeat(40),
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
      JWT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----',
      SMS_PROVIDER: 'twilio',
      TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
      TWILIO_AUTH_TOKEN: 'b'.repeat(32),
      TWILIO_MESSAGING_SERVICE_SID: 'MG' + 'c'.repeat(32),
      EMAIL_PROVIDER: 'smtp',
      SMTP_URL: 'smtps://user:pass@smtp.example.com:465',
    };

    it('accepts a valid production config and disables API docs by default', () => {
      const env = parseEnv(prod);
      expect(env.OPENAPI_ENABLED).toBe(false);
    });

    it('rejects the development routing approximation', () => {
      expect(() => parseEnv({ ...prod, ROUTING_PROVIDER: 'dev-approx' })).toThrow(
        /ROUTING_PROVIDER/,
      );
    });

    it('rejects development sign-in shortcuts', () => {
      expect(() => parseEnv({ ...prod, DEV_TEST_OTP: '123456' })).toThrow(/DEV_TEST_OTP/);
      expect(() =>
        parseEnv({ ...prod, NODE_ENV: 'staging', DEV_TEST_PHONES: '+919000000001' }),
      ).toThrow();
    });

    it('rejects wildcard CORS', () => {
      expect(() => parseEnv({ ...prod, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
    });

    it('requires real secrets instead of development fallbacks', () => {
      for (const key of ['TOKEN_HASH_SECRET', 'DATA_ENCRYPTION_KEY', 'JWT_PRIVATE_KEY']) {
        const { [key]: _omit, ...rest } = prod as Record<string, string>;
        expect(() => parseEnv(rest)).toThrow(new RegExp(key));
      }
    });

    it('rejects no-op messaging providers', () => {
      expect(() => parseEnv({ ...prod, SMS_PROVIDER: 'noop' })).toThrow(/SMS_PROVIDER/);
      expect(() => parseEnv({ ...prod, EMAIL_PROVIDER: 'noop' })).toThrow(/EMAIL_PROVIDER/);
    });

    it('validates the data encryption key length', () => {
      expect(() => parseEnv({ ...prod, DATA_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') })).toThrow(
        /DATA_ENCRYPTION_KEY/,
      );
    });

    it('requires a Maps key when Google routing is selected', () => {
      expect(() => parseEnv({ ...base, ROUTING_PROVIDER: 'google' })).toThrow(
        /GOOGLE_MAPS_API_KEY/,
      );
    });
  });
});
