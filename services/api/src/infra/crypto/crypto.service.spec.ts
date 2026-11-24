import { CryptoService } from './crypto.service.js';

const config = (overrides: Record<string, string> = {}) =>
  ({
    get: (k: string) =>
      ({
        TOKEN_HASH_SECRET: 'test-secret-test-secret-test-secret-123',
        DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64'),
        ...overrides,
      })[k],
  }) as never;

describe('CryptoService', () => {
  const c = new CryptoService(config());

  it('round-trips encrypted values with a fresh IV each time', () => {
    const a = c.encrypt('Flat 4B, Periyar Residency, Aluva');
    const b = c.encrypt('Flat 4B, Periyar Residency, Aluva');
    expect(a).not.toBe(b);
    expect(c.decrypt(a)).toBe('Flat 4B, Periyar Residency, Aluva');
  });

  it('rejects tampered ciphertext', () => {
    const enc = c.encrypt('secret');
    const tampered = enc.slice(0, -2) + (enc.endsWith('A') ? 'B' : 'A') + enc.slice(-1);
    expect(() => c.decrypt(tampered)).toThrow();
  });

  it('cannot decrypt with a different key', () => {
    const other = new CryptoService(config({ DATA_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64') }));
    expect(() => other.decrypt(c.encrypt('secret'))).toThrow();
  });

  it('scopes hashes by purpose and compares in constant time', () => {
    expect(c.hash('123456', 'otp')).not.toBe(c.hash('123456', 'refresh'));
    expect(c.equals(c.hash('x', 'p'), c.hash('x', 'p'))).toBe(true);
    expect(c.equals(c.hash('x', 'p'), c.hash('y', 'p'))).toBe(false);
    expect(c.equals('', '')).toBe(false);
  });

  it('generates 6-digit OTPs', () => {
    for (let i = 0; i < 200; i++) expect(c.otp()).toMatch(/^\d{6}$/);
  });
});
