import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { AuthTokens, DeviceInfo, OtpRequestResponse, SignInResponse } from '@tripmate/types';
import type { Redis } from 'ioredis';
import type { RequestContext } from '../../common/auth/auth.types.js';
import { CryptoService } from '../../infra/crypto/crypto.service.js';
import { EMAIL_SENDER, type EmailSender } from '../../infra/messaging/messaging.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { REDIS } from '../../infra/redis/redis.module.js';
import { AuditService } from '../audit/audit.service.js';
import { OTP_RESEND_SECONDS, OTP_TTL_SECONDS, OtpService } from '../otp/otp.service.js';
import { SessionService } from '../sessions/session.service.js';
import { StepUpService } from '../sessions/step-up.service.js';
import { MeService } from '../users/me.service.js';

const RECOVERY_TTL_SECONDS = 900;
const recoveryKey = (hash: string) => `auth:recovery:${hash}`;

const suspended = () =>
  new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', message: 'This account is suspended. Contact support.' });

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly stepUp: StepUpService,
    private readonly me: MeService,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Same response whether or not the number has an account (no enumeration). */
  requestLoginCode(phone: string, deviceId: string, ctx: RequestContext): Promise<OtpRequestResponse> {
    return this.otp.request({ purpose: 'login', destination: phone, channel: 'sms', ip: ctx.ip, deviceId });
  }

  async signIn(phone: string, code: string, device: DeviceInfo, ctx: RequestContext): Promise<SignInResponse> {
    await this.otp.verify('login', phone, code);

    let user = await this.prisma.user.findUnique({ where: { phone }, select: { id: true, status: true } });
    const isNewUser = !user;
    let deletionCancelled = false;

    if (user && (user.status === 'SUSPENDED' || user.status === 'BANNED')) throw suspended();

    const tokens = await this.prisma.$transaction(async (tx) => {
      if (!user) {
        user = await tx.user.create({ data: { phone, phoneVerifiedAt: new Date() }, select: { id: true, status: true } });
      } else if (user.status === 'DELETION_PENDING') {
        // Signing in during the grace period keeps the account.
        await tx.user.update({ where: { id: user.id }, data: { status: 'ACTIVE', deletionRequestedAt: null } });
        deletionCancelled = true;
      }
      await tx.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
      const t = await this.sessions.start(user.id, device, ctx, tx);
      await this.audit.record(
        {
          actorType: 'USER',
          actorUserId: user.id,
          action: isNewUser ? 'auth.signup' : deletionCancelled ? 'auth.login_cancelled_deletion' : 'auth.login',
          entityType: 'session',
          entityId: t.sessionId,
          after: { platform: device.platform },
          ip: ctx.ip,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
        },
        tx,
      );
      return t;
    });

    const { sessionId: _sid, ...authTokens } = tokens;
    return { ...authTokens, user: await this.me.get(user!.id), isNewUser, deletionCancelled };
  }

  refresh(refreshToken: string, ctx: RequestContext): Promise<AuthTokens> {
    return this.sessions.rotate(refreshToken, ctx);
  }

  async logout(sessionId: string): Promise<void> {
    await this.sessions.revokeSession(sessionId, 'signed_out');
  }

  async logoutAll(userId: string, ctx: RequestContext): Promise<void> {
    await this.sessions.revokeAll(userId, 'signed_out_everywhere');
    await this.audit.record({ actorType: 'USER', actorUserId: userId, action: 'auth.logout_all', entityType: 'user', entityId: userId, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId });
  }

  // ── Step-up: re-confirm with a code to the account phone before sensitive changes.

  async requestStepUp(userId: string, ctx: RequestContext): Promise<OtpRequestResponse> {
    const { phone } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true } });
    return this.otp.request({ purpose: 'step-up', destination: phone, channel: 'sms', ip: ctx.ip });
  }

  async verifyStepUp(userId: string, sessionId: string, code: string): Promise<{ validForSeconds: number }> {
    const { phone } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true } });
    await this.otp.verify('step-up', phone, code);
    return this.stepUp.grant(sessionId);
  }

  // ── Account recovery for people who lost their phone number:
  //    verified email code → short-lived recovery token → verify the new phone → signed in.

  async requestRecovery(email: string, ctx: RequestContext): Promise<OtpRequestResponse> {
    const user = await this.prisma.user.findFirst({
      where: { email, emailVerifiedAt: { not: null }, status: { in: ['ACTIVE', 'DELETION_PENDING'] } },
      select: { id: true },
    });
    // Same response either way, so the endpoint can't be used to discover registered emails.
    if (!user) return { expiresInSeconds: OTP_TTL_SECONDS, resendAfterSeconds: OTP_RESEND_SECONDS };
    return this.otp.request({ purpose: 'recovery-email', destination: email, channel: 'email', ip: ctx.ip });
  }

  async verifyRecovery(email: string, code: string): Promise<{ recoveryToken: string; expiresInSeconds: number }> {
    await this.otp.verify('recovery-email', email, code);
    const user = await this.prisma.user.findFirst({ where: { email, emailVerifiedAt: { not: null } }, select: { id: true } });
    if (!user) throw new BadRequestException({ code: 'RECOVERY_UNAVAILABLE', message: 'Recovery is not available for this account' });
    const recoveryToken = `rc_${this.crypto.token(32)}`;
    await this.redis.set(recoveryKey(this.crypto.hash(recoveryToken, 'recovery')), user.id, 'EX', RECOVERY_TTL_SECONDS);
    return { recoveryToken, expiresInSeconds: RECOVERY_TTL_SECONDS };
  }

  async requestRecoveryPhone(recoveryToken: string, phone: string, ctx: RequestContext): Promise<OtpRequestResponse> {
    const userId = await this.resolveRecovery(recoveryToken);
    await this.assertPhoneAvailable(userId, phone);
    return this.otp.request({ purpose: 'recovery-phone', destination: phone, channel: 'sms', ip: ctx.ip });
  }

  async completeRecovery(recoveryToken: string, phone: string, code: string, device: DeviceInfo, ctx: RequestContext): Promise<SignInResponse> {
    const userId = await this.resolveRecovery(recoveryToken);
    await this.otp.verify('recovery-phone', phone, code);
    await this.assertPhoneAvailable(userId, phone);
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true, email: true, status: true } });
    if (before.status === 'SUSPENDED' || before.status === 'BANNED') throw suspended();

    const tokens = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { phone, phoneVerifiedAt: new Date(), status: 'ACTIVE', deletionRequestedAt: null, lastActiveAt: new Date() },
      });
      // Whoever holds the old number must not stay signed in.
      await this.sessions.revokeAll(userId, 'account_recovered', { tx });
      const t = await this.sessions.start(userId, device, ctx, tx);
      await this.audit.record(
        { actorType: 'USER', actorUserId: userId, action: 'auth.recovery.phone_changed', entityType: 'user', entityId: userId, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
        tx,
      );
      return t;
    });
    await this.redis.del(recoveryKey(this.crypto.hash(recoveryToken, 'recovery')));
    if (before.email) {
      await this.email
        .send({
          to: before.email,
          subject: 'Your TripMate phone number was changed',
          text: `The phone number on your TripMate account was changed using account recovery, and all other devices were signed out.\n\nIf this wasn't you, contact TripMate support immediately.`,
        })
        .catch(() => undefined);
    }
    const { sessionId: _sid, ...authTokens } = tokens;
    return { ...authTokens, user: await this.me.get(userId), isNewUser: false, deletionCancelled: before.status === 'DELETION_PENDING' };
  }

  private async resolveRecovery(token: string): Promise<string> {
    const userId = token.startsWith('rc_') ? await this.redis.get(recoveryKey(this.crypto.hash(token, 'recovery'))) : null;
    if (!userId) throw new BadRequestException({ code: 'RECOVERY_EXPIRED', message: 'Recovery has expired. Start again.' });
    return userId;
  }

  private async assertPhoneAvailable(userId: string, phone: string): Promise<void> {
    const owner = await this.prisma.user.findUnique({ where: { phone }, select: { id: true } });
    if (owner && owner.id !== userId) {
      throw new ConflictException({ code: 'PHONE_IN_USE', message: 'This number is linked to another account' });
    }
  }
}
