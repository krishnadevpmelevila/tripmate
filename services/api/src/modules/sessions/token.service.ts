import { createPublicKey } from 'node:crypto';
import { Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { exportPKCS8, exportSPKI, generateKeyPair, importPKCS8, importSPKI, jwtVerify, SignJWT, type CryptoKey } from 'jose';
import { PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';

const ALG = 'Ed25519';
const ISSUER = 'tripmate-api';
const AUDIENCE = 'tripmate-app';

export interface AccessClaims {
  userId: string;
  sessionId: string;
}

/**
 * Short-lived Ed25519-signed access tokens. Keys carry a `kid` so they can be rotated:
 * sign with the current key, verify with current + JWT_PREVIOUS_PUBLIC_KEYS.
 */
@Injectable()
export class TokenService implements OnModuleInit {
  private signingKey!: CryptoKey;
  private readonly verifyKeys = new Map<string, CryptoKey>();
  private kid!: string;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TokenService.name);
  }

  async onModuleInit(): Promise<void> {
    this.kid = this.config.get('JWT_KEY_ID');
    const pem = this.config.get('JWT_PRIVATE_KEY');
    if (pem) {
      const normalised = pem.replace(/\\n/g, '\n');
      this.signingKey = await importPKCS8(normalised, ALG);
      const publicPem = createPublicKey(normalised).export({ type: 'spki', format: 'pem' }).toString();
      this.verifyKeys.set(this.kid, await importSPKI(publicPem, ALG));
    } else {
      // Development/test only (config validation requires a key when deployed).
      const pair = await generateKeyPair(ALG, { extractable: true });
      this.signingKey = pair.privateKey;
      this.verifyKeys.set(this.kid, pair.publicKey);
      this.logger.warn('JWT_PRIVATE_KEY not set: using an ephemeral key; sessions end when the API restarts');
    }
    const previous = this.config.get('JWT_PREVIOUS_PUBLIC_KEYS');
    if (previous) {
      for (const [kid, key] of Object.entries(JSON.parse(previous) as Record<string, string>)) {
        this.verifyKeys.set(kid, await importSPKI(key.replace(/\\n/g, '\n'), ALG));
      }
    }
  }

  get accessTtlSeconds(): number {
    return this.config.get('ACCESS_TOKEN_TTL_SECONDS');
  }

  async sign(claims: AccessClaims): Promise<{ token: string; expiresAt: Date }> {
    const expiresAt = new Date(Date.now() + this.accessTtlSeconds * 1000);
    const token = await new SignJWT({ sid: claims.sessionId })
      .setProtectedHeader({ alg: ALG, kid: this.kid, typ: 'at+jwt' })
      .setSubject(claims.userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(this.signingKey);
    return { token, expiresAt };
  }

  async verify(token: string): Promise<AccessClaims> {
    try {
      const { payload } = await jwtVerify(
        token,
        (header) => {
          const key = header.kid ? this.verifyKeys.get(header.kid) : undefined;
          if (!key) throw new Error('unknown kid');
          return key;
        },
        { issuer: ISSUER, audience: AUDIENCE, algorithms: [ALG], typ: 'at+jwt' },
      );
      if (typeof payload.sub !== 'string' || typeof payload['sid'] !== 'string') throw new Error('claims');
      return { userId: payload.sub, sessionId: payload['sid'] };
    } catch {
      throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Your session has expired. Sign in again.' });
    }
  }
}

/** Generates a key pair for .env files: `npm run keys:generate -w @tripmate/api`. */
export async function generateSigningKeyPem(): Promise<{ privateKey: string; publicKey: string }> {
  const pair = await generateKeyPair(ALG, { extractable: true });
  return { privateKey: await exportPKCS8(pair.privateKey), publicKey: await exportSPKI(pair.publicKey) };
}
