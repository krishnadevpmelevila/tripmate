import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { Me } from '@tripmate/types';
import type { UpdateMeBody } from '@tripmate/validation';
import type { RequestContext } from '../../common/auth/auth.types.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { SessionService } from '../sessions/session.service.js';

export const DELETION_GRACE_DAYS = 30;

const ME_INCLUDE = {
  profile: true,
  homeCity: { select: { slug: true, name: true } },
  driverVerification: { select: { status: true } },
} as const;

@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async get(userId: string): Promise<Me> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, include: ME_INCLUDE });
    if (!u || u.status === 'DELETED') throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'Account not found' });
    const p = u.profile;
    return {
      id: u.id,
      phone: u.phone,
      email: u.email,
      emailVerified: !!u.emailVerifiedAt,
      rolePreference: u.rolePreference,
      preferredLanguage: u.preferredLanguage,
      homeCity: u.homeCity,
      profile: p
        ? {
            firstName: p.firstName,
            lastName: p.lastName,
            gender: p.gender,
            sameGenderRidesOnly: p.sameGenderRidesOnly,
            bio: p.bio,
            // Profile photos arrive with the photo upload flow; no URL until then.
            photoUrl: null,
          }
        : null,
      verification: { identity: p?.identityStatus ?? null, driver: u.driverVerification?.status ?? null },
      stats: {
        ratingAverage: Number(p?.ratingAverage ?? 0),
        ratingCount: p?.ratingCount ?? 0,
        reliabilityScore: Number(p?.reliabilityScore ?? 100),
        completedTrips: (p?.completedTripsAsDriver ?? 0) + (p?.completedTripsAsPassenger ?? 0),
      },
      deletionScheduledFor:
        u.status === 'DELETION_PENDING' && u.deletionRequestedAt
          ? new Date(u.deletionRequestedAt.getTime() + DELETION_GRACE_DAYS * 86_400_000).toISOString()
          : null,
      createdAt: u.createdAt.toISOString(),
    };
  }

  async update(userId: string, body: UpdateMeBody): Promise<Me> {
    const { homeCitySlug, rolePreference, preferredLanguage, ...profile } = body;
    let homeCityId: string | undefined;
    if (homeCitySlug) {
      const city = await this.prisma.city.findFirst({ where: { slug: homeCitySlug, isActive: true }, select: { id: true } });
      if (!city) throw new UnprocessableEntityException({ code: 'CITY_NOT_AVAILABLE', message: 'TripMate is not available in that city yet' });
      homeCityId = city.id;
    }
    const existing = await this.prisma.profile.findUnique({ where: { userId }, select: { userId: true } });
    if (!existing && Object.keys(profile).length > 0 && !profile.firstName) {
      throw new UnprocessableEntityException({ code: 'PROFILE_INCOMPLETE', message: 'Add your first name to set up your profile' });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { rolePreference, preferredLanguage, homeCityId } });
      if (Object.keys(profile).length > 0) {
        // Prisma validates both branches of an upsert, so create and update separately.
        if (existing) await tx.profile.update({ where: { userId }, data: profile });
        else await tx.profile.create({ data: { userId, ...profile, firstName: profile.firstName! } });
      }
    });
    return this.get(userId);
  }

  /**
   * Schedules deletion: the account is hidden and signed out everywhere now, and anonymised after
   * the grace period unless the user signs in again. Caller must have stepped up.
   */
  async requestDeletion(userId: string, ctx: RequestContext): Promise<{ deletionScheduledFor: string }> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status: 'DELETION_PENDING', deletionRequestedAt: now } });
      await this.sessions.revokeAll(userId, 'account_deletion_requested', { tx });
      await this.audit.record(
        { actorType: 'USER', actorUserId: userId, action: 'account.deletion_requested', entityType: 'user', entityId: userId, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
        tx,
      );
    });
    return { deletionScheduledFor: new Date(now.getTime() + DELETION_GRACE_DAYS * 86_400_000).toISOString() };
  }
}
