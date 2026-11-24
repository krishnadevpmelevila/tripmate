import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { Global, Injectable, Module } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.js';

const ENC_VERSION = 'v1';

/**
 * Hashing and encryption primitives.
 * - hash(): keyed HMAC-SHA256 for values we look up but never need back (OTPs, refresh tokens).
 * - encrypt()/decrypt(): AES-256-GCM for values we must read back (addresses, TOTP secrets).
 */
@Injectable()
export class CryptoService {
  private readonly hmacKey: Buffer;
  private readonly encKey: Buffer;

  constructor(config: AppConfig) {
    this.hmacKey = Buffer.from(config.get('TOKEN_HASH_SECRET'), 'utf8');
    this.encKey = Buffer.from(config.get('DATA_ENCRYPTION_KEY'), 'base64');
  }

  hash(value: string, purpose: string): string {
    return createHmac('sha256', this.hmacKey).update(`${purpose}:${value}`).digest('hex');
  }

  /** Constant-time comparison of two hex digests. */
  equals(a: string, b: string): boolean {
    const x = Buffer.from(a, 'hex');
    const y = Buffer.from(b, 'hex');
    return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
  }

  token(bytes = 32): string {
    return randomBytes(bytes).toString('base64url');
  }

  /** Uniformly random 6-digit code. */
  otp(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encKey, iv);
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return `${ENC_VERSION}.${Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url')}`;
  }

  decrypt(payload: string): string {
    const [version, body] = payload.split('.');
    if (version !== ENC_VERSION || !body) throw new Error('Unsupported ciphertext');
    const raw = Buffer.from(body, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', this.encKey, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  }
}

@Global()
@Module({ providers: [CryptoService], exports: [CryptoService] })
export class CryptoModule {}
