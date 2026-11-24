import { randomUUID } from 'node:crypto';
import { ForbiddenException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { AuthTokens, DeviceInfo, SessionSummary } from '@tripmate/types';
import type { Redis } from 'ioredis';
import { PinoLogger } from 'nestjs-pino';
import type { RequestContext } from '../../common/auth/auth.types.js';
import { AppConfig } from '../../config/app-config.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CryptoService } from '../../infra/crypto/crypto.service.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { REDIS } from '../../infra/redis/redis.module.js';
import { AuditService } from '../audit/audit.service.js';
import { TokenService } from './token.service.js';

type Tx = Prisma.TransactionClient;

const REVOKED_KEY = (sessionId: string) => `auth:revoked:${sessionId}`;

const invalid = () =>
  new UnauthorizedException({ code: 'INVALID_REFRESH_TOKEN', message: 'Your session has ended. Sign in again.' });

/**
 * Device sessions with rotating refresh tokens.
 *
 * Every refresh issues a new token and retires the old one. Each device has a stable
 * session id (the rotation "family"). Presenting a retired token means it was copied, so the
 * whole family is revoked (refresh-token reuse detection). Refresh tokens are stored only as HMACs.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly config: AppConfig,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SessionService.name);
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.config.get('REFRESH_TOKEN_TTL_DAYS') * 86_400_000);
  }

  private async mint(
    tx: Tx | PrismaService,
    userId: string,
    sessionId: string,
    device: { id?: string; name?: string; platform?: DeviceInfo['platform'] | null; appVersion?: string },
    ctx: RequestContext,
  ): Promise<AuthTokens> {
    const refreshToken = `rt_${this.crypto.token(32)}`;
    const expiresAt = this.refreshExpiry();
    await tx.session.create({
      data: {
        userId,
        familyId: sessionId,
        refreshTokenHash: this.crypto.hash(refreshToken, 'refresh'),
        deviceId: device.id ?? null,
        deviceName: device.name ?? null,
        platform: device.platform ?? null,
        appVersion: device.appVersion ?? null,
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
        expiresAt,
      },
    });
    const access = await this.tokens.sign({ userId, sessionId });
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt.toISOString(),
      refreshToken,
      refreshTokenExpiresAt: expiresAt.toISOString(),
    };
  }

  /** Starts a new device session. */
  async start(userId: string, device: DeviceInfo, ctx: RequestContext, tx?: Tx): Promise<AuthTokens & { sessionId: string }> {
    const sessionId = randomUUID();
    return { ...(await this.mint(tx ?? this.prisma, userId, sessionId, device, ctx)), sessionId };
  }

  async rotate(refreshToken: string, ctx: RequestContext): Promise<AuthTokens> {
    const row = await this.prisma.session.findUnique({
      where: { refreshTokenHash: this.crypto.hash(refreshToken, 'refresh') },
      include: { user: { select: { status: true } } },
    });
    if (!row) throw invalid();

    if (row.rotatedAt) {
      await this.revokeSession(row.familyId, 'refresh_token_reused');
      await this.audit.record({
        actorType: 'SYSTEM',
        action: 'auth.refresh_token_reused',
        entityType: 'session',
        entityId: row.familyId,
        after: { userId: row.userId },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });
      this.logger.warn({ sessionId: row.familyId }, 'Refresh token reuse detected; session revoked');
      throw invalid();
    }
    if (row.revokedAt || row.expiresAt <= new Date()) throw invalid();
    if (row.user.status === 'SUSPENDED' || row.user.status === 'BANNED') {
      await this.revokeSession(row.familyId, 'account_suspended');
      throw new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', message: 'This account is suspended. Contact support.' });
    }
    if (row.user.status === 'DELETED') throw invalid();

    return this.prisma.$transaction(async (tx) => {
      // Conditional retire: if a concurrent request already rotated this token, treat it as reuse.
      const retired = await tx.session.updateMany({
        where: { id: row.id, rotatedAt: null, revokedAt: null },
        data: { rotatedAt: new Date(), revokedAt: new Date(), revokedReason: 'rotated', lastUsedAt: new Date() },
      });
      if (retired.count !== 1) throw invalid();
      return this.mint(
        tx,
        row.userId,
        row.familyId,
        { id: row.deviceId ?? undefined, name: row.deviceName ?? undefined, platform: row.platform, appVersion: row.appVersion ?? undefined },
        ctx,
      );
    });
  }

  /** Revokes a device session; its access tokens stop working immediately. */
  async revokeSession(sessionId: string, reason: string, tx?: Tx): Promise<void> {
    await (tx ?? this.prisma).session.updateMany({
      where: { familyId: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    await this.redis
      .set(REVOKED_KEY(sessionId), reason, 'EX', this.tokens.accessTtlSeconds + 60)
      .catch((err: Error) => this.logger.warn({ err: err.message }, 'Could not cache session revocation'));
  }

  async revokeAll(userId: string, reason: string, opts: { except?: string; tx?: Tx } = {}): Promise<number> {
    const db = opts.tx ?? this.prisma;
    const active = await db.session.findMany({
      where: { userId, revokedAt: null, ...(opts.except ? { familyId: { not: opts.except } } : {}) },
      select: { familyId: true },
      distinct: ['familyId'],
    });
    for (const s of active) await this.revokeSession(s.familyId, reason, opts.tx);
    return active.length;
  }

  /**
   * Whether an access token's session is still live. Uses the Redis revocation cache, and falls
   * back to the database if Redis is unavailable (never fails open).
   */
  async isActive(sessionId: string): Promise<boolean> {
    try {
      return (await this.redis.exists(REVOKED_KEY(sessionId))) === 0;
    } catch {
      const live = await this.prisma.session.count({ where: { familyId: sessionId, revokedAt: null, expiresAt: { gt: new Date() } } });
      return live > 0;
    }
  }

  async list(userId: string, currentSessionId: string): Promise<SessionSummary[]> {
    const rows = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.familyId,
      deviceName: r.deviceName,
      platform: r.platform,
      appVersion: r.appVersion,
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt.toISOString(),
      current: r.familyId === currentSessionId,
    }));
  }

  /** Signs out one of the user's own devices. Other users' sessions are indistinguishable from missing. */
  async revokeOwn(userId: string, sessionId: string): Promise<void> {
    const owned = await this.prisma.session.count({ where: { userId, familyId: sessionId, revokedAt: null } });
    if (!owned) throw new NotFoundException({ code: 'SESSION_NOT_FOUND', message: 'Session not found' });
    await this.revokeSession(sessionId, 'signed_out_remotely');
  }
}
