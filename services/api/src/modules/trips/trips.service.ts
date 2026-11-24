import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, HttpException, HttpStatus } from '@nestjs/common';
import type { BookingStatus, DriverTrip, DriverTripSummary, LocationSample, TripPassenger } from '@tripmate/types';
import type { CancelTripBody, LocationSampleBody } from '@tripmate/validation';
import type { Redis } from 'ioredis';
import type { RequestContext } from '../../common/auth/auth.types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { REDIS } from '../../infra/redis/redis.module.js';
import { AuditService } from '../audit/audit.service.js';
import { transitionBooking } from '../bookings/booking-transitions.js';
import { ChatService } from '../chat/chat.service.js';
import { RatingsService } from '../ratings/ratings.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { MEMBER_SELECT, publicMember, vehicleSummary } from '../rides/presenters.js';
import { pastTripWhere, upcomingTripWhere } from './trip-window.js';

const notFound = () => new NotFoundException({ code: 'TRIP_NOT_FOUND', message: 'Trip not found' });
const START_EARLY_MS = 30 * 60_000;
const LOCATION_MIN_INTERVAL_SECONDS = 3;
const SEATED: BookingStatus[] = ['ACCEPTED', 'CONFIRMED', 'DRIVER_ARRIVED', 'IN_PROGRESS', 'COMPLETED'];

const TRIP_INCLUDE = {
  vehicle: true,
  bookings: { include: { passenger: { select: MEMBER_SELECT } }, orderBy: { createdAt: 'asc' } },
} as const satisfies Prisma.TripInclude;

type TripRow = Prisma.TripGetPayload<{ include: typeof TRIP_INCLUDE }>;

function toPassenger(b: TripRow['bookings'][number], t: TripRow): TripPassenger {
  const frac = (lat: number, lng: number) =>
    Math.min(1, Math.hypot(lat - t.originLat, lng - t.originLng) / (Math.hypot(t.destinationLat - t.originLat, t.destinationLng - t.originLng) || 1));
  const at = (lat: number, lng: number) => new Date(t.departureAt.getTime() + frac(lat, lng) * t.routeDurationSeconds * 1000).toISOString();
  return {
    bookingId: b.id,
    status: b.status,
    seats: b.seats,
    passenger: publicMember(b.passenger),
    pickup: { label: b.pickupLabel, lat: b.pickupLat, lng: b.pickupLng, eta: at(b.pickupLat, b.pickupLng) },
    dropoff: { label: b.dropoffLabel, lat: b.dropoffLat, lng: b.dropoffLng, eta: at(b.dropoffLat, b.dropoffLng) },
    contribution: b.contributionAmount === null ? null : { amount: Number(b.contributionAmount), currency: b.currency },
    messageToDriver: b.messageToDriver,
    expiresAt: b.expiresAt?.toISOString() ?? null,
  };
}

function toDriverTrip(t: TripRow): DriverTrip {
  return {
    id: t.id,
    rideOfferId: t.rideOfferId,
    status: t.status,
    departureAt: t.departureAt.toISOString(),
    origin: { label: t.originLabel, lat: t.originLat, lng: t.originLng },
    destination: { label: t.destinationLabel, lat: t.destinationLat, lng: t.destinationLng },
    polyline: t.routePolyline,
    seatsTotal: t.seatsTotal,
    seatsBooked: t.seatsBooked,
    vehicle: vehicleSummary(t.vehicle, true),
    passengers: t.bookings.filter((b) => SEATED.includes(b.status)).map((b) => toPassenger(b, t)),
    requests: t.bookings.filter((b) => b.status === 'REQUESTED').map((b) => toPassenger(b, t)),
  };
}

@Injectable()
export class TripsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly ratings: RatingsService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  private async loadForDriver(driverId: string, tripId: string): Promise<TripRow> {
    const t = await this.prisma.trip.findFirst({ where: { id: tripId, driverId }, include: TRIP_INCLUDE });
    if (!t) throw notFound();
    return t;
  }

  async get(driverId: string, tripId: string): Promise<DriverTrip> {
    return toDriverTrip(await this.loadForDriver(driverId, tripId));
  }

  async listForDriver(driverId: string, when: 'upcoming' | 'past'): Promise<DriverTripSummary[]> {
    const trips = await this.prisma.trip.findMany({
      where: { driverId, ...(when === 'upcoming' ? upcomingTripWhere() : pastTripWhere()) },
      orderBy: { departureAt: when === 'upcoming' ? 'asc' : 'desc' },
      take: 50,
      include: { _count: { select: { bookings: { where: { status: 'REQUESTED' } } } } },
    });
    return trips.map((t) => ({ id: t.id, departureAt: t.departureAt.toISOString(), status: t.status, seatsTotal: t.seatsTotal, seatsBooked: t.seatsBooked, pendingRequests: t._count.bookings }));
  }

  private broadcast(t: { id: string; driverId: string }, passengerIds: string[]): void {
    this.realtime.toRoom(`trip:${t.id}`, 'trip.updated', { tripId: t.id });
    for (const id of [t.driverId, ...passengerIds]) this.realtime.toUser(id, 'trip.updated', { tripId: t.id });
  }

  /** Starting the trip turns on live location. Unanswered requests expire. */
  async start(driverId: string, tripId: string): Promise<DriverTrip> {
    const t = await this.loadForDriver(driverId, tripId);
    if (t.status !== 'SCHEDULED') throw new ConflictException({ code: 'INVALID_TRIP_STATE', message: 'This trip can’t be started' });
    if (t.departureAt.getTime() - Date.now() > START_EARLY_MS) {
      throw new ForbiddenException({ code: 'TOO_EARLY', message: 'You can start the trip up to 30 minutes before departure' });
    }
    await this.prisma.$transaction(async (tx) => {
      const ok = await tx.trip.updateMany({ where: { id: tripId, status: 'SCHEDULED' }, data: { status: 'IN_PROGRESS', startedAt: new Date() } });
      if (ok.count !== 1) throw new ConflictException({ code: 'TRIP_CHANGED', message: 'This trip just changed. Refresh and try again.' });
      for (const b of t.bookings) {
        if (b.status === 'REQUESTED' || b.status === 'ACCEPTED') await transitionBooking(tx, { bookingId: b.id, to: 'EXPIRED', actor: 'SYSTEM', metadata: { reason: 'trip_started' } });
      }
      await tx.tripEvent.create({ data: { tripId, type: 'STARTED', actorUserId: driverId } });
    });
    this.broadcast(t, t.bookings.map((b) => b.passengerId));
    return this.get(driverId, tripId);
  }

  /** Per-passenger steps during the trip. */
  async bookingStep(driverId: string, tripId: string, bookingId: string, step: 'arrived' | 'picked-up' | 'dropped-off'): Promise<DriverTrip> {
    const t = await this.loadForDriver(driverId, tripId);
    const b = t.bookings.find((x) => x.id === bookingId);
    if (!b) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
    if (t.status !== 'IN_PROGRESS') throw new ConflictException({ code: 'TRIP_NOT_STARTED', message: 'Start the trip first' });
    const to: BookingStatus = step === 'arrived' ? 'DRIVER_ARRIVED' : step === 'picked-up' ? 'IN_PROGRESS' : 'COMPLETED';
    await this.prisma.$transaction(async (tx) => {
      await transitionBooking(tx, { bookingId, to, actor: 'DRIVER', actorUserId: driverId });
      await tx.tripEvent.create({
        data: { tripId, type: step === 'arrived' ? 'ARRIVED_AT_STOP' : step === 'picked-up' ? 'PASSENGER_PICKED_UP' : 'PASSENGER_DROPPED_OFF', actorUserId: driverId, metadata: { bookingId } },
      });
      if (step === 'arrived') await this.chat.system(tx, bookingId, 'Your driver has arrived at the pickup point.');
      if (step === 'dropped-off') await tx.profile.updateMany({ where: { userId: b.passengerId }, data: { completedTripsAsPassenger: { increment: 1 } } });
    });
    if (step === 'dropped-off') await this.ratings.recomputeReliability(b.passengerId).catch(() => undefined);
    this.broadcast(t, [b.passengerId]);
    return this.get(driverId, tripId);
  }

  /**
   * Ends the trip. Passengers still on board are dropped off; anyone never picked up is cancelled
   * (not counted as a no-show — the driver reports no-shows explicitly).
   */
  async complete(driverId: string, tripId: string): Promise<DriverTrip> {
    const t = await this.loadForDriver(driverId, tripId);
    if (t.status !== 'IN_PROGRESS') throw new ConflictException({ code: 'INVALID_TRIP_STATE', message: 'Only a trip in progress can be completed' });
    const onboard = t.bookings.filter((b) => b.status === 'IN_PROGRESS');
    await this.prisma.$transaction(async (tx) => {
      for (const b of onboard) {
        await transitionBooking(tx, { bookingId: b.id, to: 'COMPLETED', actor: 'DRIVER', actorUserId: driverId });
        await tx.profile.updateMany({ where: { userId: b.passengerId }, data: { completedTripsAsPassenger: { increment: 1 } } });
      }
      for (const b of t.bookings.filter((x) => x.status === 'CONFIRMED' || x.status === 'DRIVER_ARRIVED')) {
        await transitionBooking(tx, { bookingId: b.id, to: 'CANCELLED', actor: 'DRIVER', actorUserId: driverId, cancellation: { reason: 'OTHER', note: 'Not picked up' } });
      }
      await tx.trip.update({ where: { id: tripId }, data: { status: 'COMPLETED', completedAt: new Date() } });
      await tx.profile.updateMany({ where: { userId: driverId }, data: { completedTripsAsDriver: { increment: 1 } } });
      await tx.tripEvent.create({ data: { tripId, type: 'COMPLETED', actorUserId: driverId } });
    });
    for (const id of [driverId, ...onboard.map((b) => b.passengerId)]) await this.ratings.recomputeReliability(id).catch(() => undefined);
    this.broadcast(t, t.bookings.map((b) => b.passengerId));
    return this.get(driverId, tripId);
  }

  /**
   * Driver cancels a trip before it starts. Every live booking is cancelled with the reason, seats
   * are released, passengers are told, and the cancellation is audited. (BackupMatch, Phase 4,
   * offers affected passengers alternatives.)
   */
  async cancel(driverId: string, tripId: string, body: CancelTripBody, ctx: RequestContext): Promise<DriverTrip> {
    const t = await this.loadForDriver(driverId, tripId);
    if (t.status !== 'SCHEDULED') throw new ConflictException({ code: 'INVALID_TRIP_STATE', message: 'Only an upcoming trip can be cancelled' });
    const affected = t.bookings.filter((b) => ['REQUESTED', 'ACCEPTED', 'CONFIRMED'].includes(b.status));
    await this.prisma.$transaction(async (tx) => {
      for (const b of affected) {
        await transitionBooking(tx, {
          bookingId: b.id,
          to: 'CANCELLED',
          actor: 'DRIVER',
          actorUserId: driverId,
          cancellation: { reason: 'DRIVER_CANCELLED_TRIP', note: body.note },
        });
        await this.chat.system(tx, b.id, 'The driver cancelled this trip.');
      }
      await tx.trip.update({
        where: { id: tripId },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancellationReason: body.reason, cancellationNote: body.note },
      });
      await tx.tripEvent.create({ data: { tripId, type: 'CANCELLED', actorUserId: driverId, metadata: { reason: body.reason, affectedBookings: affected.length } } });
      await this.audit.record(
        { actorType: 'USER', actorUserId: driverId, action: 'trip.cancelled', entityType: 'trip', entityId: tripId, cityId: t.cityId, after: { reason: body.reason, affectedBookings: affected.length }, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
        tx,
      );
    });
    await this.ratings.recomputeReliability(driverId).catch(() => undefined);
    this.broadcast(t, affected.map((b) => b.passengerId));
    return this.get(driverId, tripId);
  }

  /** Driver's position during an active trip. Stored for the retention period and pushed to participants. */
  async recordLocation(driverId: string, tripId: string, body: LocationSampleBody): Promise<void> {
    const t = await this.prisma.trip.findFirst({ where: { id: tripId, driverId }, select: { id: true, status: true } });
    if (!t) throw notFound();
    if (t.status !== 'IN_PROGRESS') throw new ForbiddenException({ code: 'TRIP_NOT_ACTIVE', message: 'Location is only shared during an active trip' });
    const fresh = await this.redis.set(`trip:loc:${tripId}`, '1', 'EX', LOCATION_MIN_INTERVAL_SECONDS, 'NX').catch(() => 'OK');
    if (fresh !== 'OK') throw new HttpException({ code: 'RATE_LIMITED', message: 'Location updates are limited to one every few seconds' }, HttpStatus.TOO_MANY_REQUESTS);
    const recordedAt = new Date(body.recordedAt);
    await this.prisma.tripLocation.create({
      data: { tripId, userId: driverId, lat: body.lat, lng: body.lng, accuracyMeters: body.accuracyMeters, headingDegrees: body.headingDegrees, speedMps: body.speedMps, recordedAt },
    });
    const sample: LocationSample = { lat: body.lat, lng: body.lng, headingDegrees: body.headingDegrees, speedMps: body.speedMps, recordedAt: recordedAt.toISOString() };
    this.realtime.toRoom(`trip:${tripId}`, 'trip.location', { tripId, ...sample });
  }

  /** Latest position, for participants of an active trip only. */
  async latestLocation(userId: string, tripId: string): Promise<LocationSample | null> {
    const t = await this.prisma.trip.findFirst({
      where: {
        id: tripId,
        status: 'IN_PROGRESS',
        OR: [{ driverId: userId }, { bookings: { some: { passengerId: userId, status: { in: ['ACCEPTED', 'CONFIRMED', 'DRIVER_ARRIVED', 'IN_PROGRESS'] } } } }],
      },
      select: { id: true },
    });
    if (!t) throw new NotFoundException({ code: 'LOCATION_UNAVAILABLE', message: 'Live location isn’t available for this trip' });
    const l = await this.prisma.tripLocation.findFirst({ where: { tripId }, orderBy: { recordedAt: 'desc' } });
    return l ? { lat: l.lat, lng: l.lng, headingDegrees: l.headingDegrees, speedMps: l.speedMps, recordedAt: l.recordedAt.toISOString() } : null;
  }

  /** Job: delete location samples older than each city's retention period. */
  async purgeLocations(): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM trip_locations tl USING trips t, city_policies p
      WHERE tl.trip_id = t.id AND p.city_id = t.city_id
        AND tl.created_at < now() - (p.location_retention_days * interval '1 day')`;
  }
}
