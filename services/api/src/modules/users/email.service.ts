import { ConflictException, Inject, Injectable, BadRequestException } from '@nestjs/common';
import type { OtpRequestResponse } from '@tripmate/types';
import type { Redis } from 'ioredis';
import type { RequestContext } from '../../common/auth/auth.types.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { REDIS } from '../../infra/redis/redis.module.js';
import { AuditService } from '../audit/audit.service.js';
import { OtpService } from '../otp/otp.service.js';

const pendingKey = (userId: string) => `email:pending:${userId}`;

/** Adds or changes the account email, confirmed by a code sent to the new address. */
@Injectable()
export class EmailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async requestChange(userId: string, email: string, ctx: RequestContext): Promise<OtpRequestResponse> {
    await this.assertAvailable(userId, email);
    const res = await this.otp.request({ purpose: 'email-verify', destination: email, channel: 'email', ip: ctx.ip });
    await this.redis.set(pendingKey(userId), email, 'EX', res.expiresInSeconds);
    return res;
  }

  async confirm(userId: string, code: string, ctx: RequestContext): Promise<{ email: string }> {
    const email = await this.redis.get(pendingKey(userId));
    if (!email) throw new BadRequestException({ code: 'OTP_EXPIRED', message: 'This code has expired. Request a new one.' });
    await this.otp.verify('email-verify', email, code);
    await this.assertAvailable(userId, email);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { email, emailVerifiedAt: new Date() } });
      await this.audit.record(
        { actorType: 'USER', actorUserId: userId, action: 'account.email_verified', entityType: 'user', entityId: userId, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
        tx,
      );
    });
    await this.redis.del(pendingKey(userId));
    return { email };
  }

  private async assertAvailable(userId: string, email: string): Promise<void> {
    const owner = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (owner && owner.id !== userId) {
      throw new ConflictException({ code: 'EMAIL_IN_USE', message: 'This email is linked to another account' });
    }
  }
}
