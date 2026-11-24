import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { RatingBody } from '@tripmate/validation';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { reliabilityScore } from './reliability.js';

const RATING_WINDOW_MS = 7 * 86_400_000;
const LATE_CANCEL_MS = 2 * 3600_000;

type Db = Prisma.TransactionClient | PrismaService;

@Injectable()
export class RatingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Either side rates the other once, within 7 days of the trip completing. */
  async rate(userId: string, bookingId: string, body: RatingBody): Promise<{ ok: true }> {
    const b = await this.prisma.booking.findFirst({
      where: { id: bookingId, OR: [{ passengerId: userId }, { trip: { driverId: userId } }] },
      include: { trip: { select: { id: true, driverId: true } } },
    });
    if (!b) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
    if (b.status !== 'COMPLETED' || !b.completedAt) throw new ForbiddenException({ code: 'NOT_RATEABLE', message: 'You can rate after the trip is completed' });
    if (Date.now() - b.completedAt.getTime() > RATING_WINDOW_MS) throw new ForbiddenException({ code: 'RATING_WINDOW_CLOSED', message: 'Ratings close 7 days after a trip' });

    const isPassenger = b.passengerId === userId;
    const rateeId = isPassenger ? b.trip.driverId : b.passengerId;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.rating.create({
          data: {
            tripId: b.trip.id,
            bookingId,
            raterId: userId,
            rateeId,
            direction: isPassenger ? 'PASSENGER_TO_DRIVER' : 'DRIVER_TO_PASSENGER',
            stars: body.stars,
            tags: body.tags,
            comment: body.comment,
          },
        });
        const agg = await tx.rating.aggregate({ where: { rateeId }, _avg: { stars: true }, _count: true });
        await tx.profile.updateMany({ where: { userId: rateeId }, data: { ratingAverage: agg._avg.stars ?? 0, ratingCount: agg._count } });
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw new ConflictException({ code: 'ALREADY_RATED', message: 'You’ve already rated this trip' });
      throw err;
    }
    return { ok: true };
  }

  /** Recomputes a member's reliability from the last 90 days of trips as driver and passenger. */
  async recomputeReliability(userId: string, db: Db = this.prisma): Promise<number> {
    const since = new Date(Date.now() - 90 * 86_400_000);
    const [row] = await db.$queryRaw<{ completed: number; late: number; noshow: number }[]>`
      SELECT
        (SELECT count(*) FROM bookings b WHERE b.passenger_id = ${userId}::uuid AND b.status = 'COMPLETED' AND b.completed_at >= ${since})
          + (SELECT count(*) FROM trips t WHERE t.driver_id = ${userId}::uuid AND t.status = 'COMPLETED' AND t.completed_at >= ${since})
          AS completed,
        (SELECT count(*) FROM bookings b JOIN trips t ON t.id = b.trip_id
           WHERE b.cancelled_at >= ${since} AND b.cancelled_at > t.departure_at - ${LATE_CANCEL_MS / 1000} * interval '1 second'
             AND b.accepted_at IS NOT NULL
             AND ((b.passenger_id = ${userId}::uuid AND b.cancelled_by = 'PASSENGER')
               OR (t.driver_id = ${userId}::uuid AND b.cancelled_by = 'DRIVER' AND b.cancellation_reason IN ('DRIVER_CANCELLED_TRIP', 'DRIVER_REJECTED'))))
          AS late,
        (SELECT count(*) FROM bookings b JOIN trips t ON t.id = b.trip_id
           WHERE b.cancelled_at >= ${since}
             AND ((b.passenger_id = ${userId}::uuid AND b.cancellation_reason = 'PASSENGER_NO_SHOW')
               OR (t.driver_id = ${userId}::uuid AND b.cancellation_reason = 'DRIVER_NO_SHOW')))
          AS noshow`;
    const score = reliabilityScore(Number(row?.completed ?? 0), Number(row?.late ?? 0), Number(row?.noshow ?? 0));
    await db.profile.updateMany({ where: { userId }, data: { reliabilityScore: score } });
    return score;
  }
}
