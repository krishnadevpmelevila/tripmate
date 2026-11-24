import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DELETION_GRACE_DAYS } from './me.service.js';

/**
 * Anonymises accounts whose deletion grace period has ended. Personal data is removed; records
 * other people rely on (trips, bookings, ratings, safety reports) are kept, attributed to
 * "Deleted user". Run daily by the worker.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AccountDeletionService.name);
  }

  async anonymiseDue(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - DELETION_GRACE_DAYS * 86_400_000);
    const due = await this.prisma.user.findMany({
      where: { status: 'DELETION_PENDING', deletionRequestedAt: { lte: cutoff } },
      select: { id: true },
      take: 500,
    });
    for (const { id } of due) await this.anonymise(id);
    if (due.length) this.logger.info({ count: due.length }, 'Anonymised deleted accounts');
    return due.length;
  }

  async anonymise(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.savedLocation.deleteMany({ where: { userId } });
      await tx.emergencyContact.deleteMany({ where: { userId } });
      await tx.deviceToken.deleteMany({ where: { userId } });
      await tx.session.deleteMany({ where: { userId } });
      await tx.userBlock.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
      await tx.notificationPreference.deleteMany({ where: { userId } });
      await tx.profile.updateMany({
        where: { userId },
        data: { firstName: 'Deleted user', lastName: null, photoKey: null, bio: null, dateOfBirth: null, ridePreferences: {} },
      });
      await tx.user.update({
        where: { id: userId },
        data: {
          phone: `deleted:${userId}`,
          phoneVerifiedAt: null,
          email: null,
          emailVerifiedAt: null,
          isPilotParticipant: false,
          status: 'DELETED',
          deletedAt: new Date(),
        },
      });
      await this.audit.record({ actorType: 'SYSTEM', action: 'account.anonymised', entityType: 'user', entityId: userId }, tx);
    });
  }
}
