import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { BlockedUser } from '@tripmate/types';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

/** Blocking hides two people from each other in matching, groups and chat (enforced from Phase 3). */
@Injectable()
export class BlocksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<BlockedUser[]> {
    const rows = await this.prisma.userBlock.findMany({
      where: { blockerId: userId },
      include: { blocked: { select: { profile: { select: { firstName: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      userId: r.blockedId,
      firstName: r.blocked.profile?.firstName ?? 'TripMate member',
      blockedAt: r.createdAt.toISOString(),
    }));
  }

  async block(userId: string, targetId: string): Promise<void> {
    if (userId === targetId) throw new UnprocessableEntityException({ code: 'BLOCK_SELF', message: "You can't block yourself" });
    const target = await this.prisma.user.findFirst({ where: { id: targetId, status: { not: 'DELETED' } }, select: { id: true } });
    if (!target) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    await this.prisma.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId: userId, blockedId: targetId } },
      create: { blockerId: userId, blockedId: targetId },
      update: {},
    });
  }

  async unblock(userId: string, targetId: string): Promise<void> {
    await this.prisma.userBlock.deleteMany({ where: { blockerId: userId, blockedId: targetId } });
  }
}
