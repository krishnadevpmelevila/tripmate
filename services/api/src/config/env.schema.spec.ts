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

    it('requires a Maps key when Google routing is selected', () => {
      expect(() => parseEnv({ ...base, ROUTING_PROVIDER: 'google' })).toThrow(
        /GOOGLE_MAPS_API_KEY/,
      );
    });
  });
});
