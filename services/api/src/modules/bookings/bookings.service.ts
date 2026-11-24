import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { bookingContribution } from '@tripmate/shared';
import type { Booking as BookingView, BookingStatus } from '@tripmate/types';
import { DRIVER_CANCEL_REASONS, PASSENGER_CANCEL_REASONS, type CancelBookingBody, type CreateBookingBody } from '@tripmate/validation';
import { PinoLogger } from 'nestjs-pino';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ChatService } from '../chat/chat.service.js';
import { CityPolicyService } from '../cities/city-policy.service.js';
import { RatingsService } from '../ratings/ratings.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { MEMBER_SELECT, publicMember, vehicleSummary } from '../rides/presenters.js';
import { pastTripWhere, upcomingTripWhere } from '../trips/trip-window.js';
import { transitionBooking } from './booking-transitions.js';

const notFound = () => new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
/** Statuses in which the full vehicle registration is shown to the passenger. */
const REVEAL_REGISTRATION: BookingStatus[] = ['CONFIRMED', 'DRIVER_ARRIVED', 'IN_PROGRESS', 'COMPLETED'];
const LIVE: BookingStatus[] = ['REQUESTED', 'ACCEPTED', 'CONFIRMED', 'DRIVER_ARRIVED', 'IN_PROGRESS'];

export const BOOKING_INCLUDE = {
  trip: { include: { vehicle: true, driver: { select: MEMBER_SELECT }, rideOffer: { select: { autoAccept: true, autoAcceptMinRating: true } } } },
  passenger: { select: MEMBER_SELECT },
  events: { orderBy: { createdAt: 'asc' } },
  conversations: { select: { id: true }, take: 1 },
  ratings: { select: { raterId: true } },
} as const satisfies Prisma.BookingInclude;

type BookingRow = Prisma.BookingGetPayload<{ include: typeof BOOKING_INCLUDE }>;

function eta(departureAt: Date, durationSeconds: number, lat: number, lng: number, origin: { lat: number; lng: number }, dest: { lat: number; lng: number }): string {
  // Linear estimate along the route by straight-line progress; good enough for display.
  const total = Math.hypot(dest.lat - origin.lat, dest.lng - origin.lng) || 1;
  const done = Math.min(1, Math.hypot(lat - origin.lat, lng - origin.lng) / total);
  return new Date(departureAt.getTime() + done * durationSeconds * 1000).toISOString();
}

export function toBookingView(b: BookingRow, viewerId: string): BookingView {
  const t = b.trip;
  const tripOrigin = { lat: t.originLat, lng: t.originLng };
  const tripDest = { lat: t.destinationLat, lng: t.destinationLng };
  const cancelEvent = [...b.events].reverse().find((e) => e.toStatus === 'CANCELLED');
  return {
    id: b.id,
    viewerRole: b.passengerId === viewerId ? 'PASSENGER' : 'DRIVER',
    status: b.status,
    seats: b.seats,
    pickup: { label: b.pickupLabel, lat: b.pickupLat, lng: b.pickupLng, eta: eta(t.departureAt, t.routeDurationSeconds, b.pickupLat, b.pickupLng, tripOrigin, tripDest) },
    dropoff: { label: b.dropoffLabel, lat: b.dropoffLat, lng: b.dropoffLng, eta: eta(t.departureAt, t.routeDurationSeconds, b.dropoffLat, b.dropoffLng, tripOrigin, tripDest) },
    contribution:
      b.contributionAmount === null
        ? null
        : { amount: Number(b.contributionAmount), currency: b.currency, breakdown: (b.contributionBreakdown as Record<string, number> | null) ?? null },
    messageToDriver: b.messageToDriver,
    expiresAt: b.expiresAt?.toISOString() ?? null,
    cancellation:
      b.status === 'CANCELLED' && b.cancellationReason
        ? { by: b.cancelledBy ?? 'SYSTEM', reason: b.cancellationReason, note: b.cancellationNote, at: (b.cancelledAt ?? cancelEvent?.createdAt ?? new Date()).toISOString() }
        : null,
    trip: {
      id: t.id,
      status: t.status,
      departureAt: t.departureAt.toISOString(),
      origin: { label: t.originLabel, ...tripOrigin },
      destination: { label: t.destinationLabel, ...tripDest },
      polyline: t.routePolyline,
      vehicle: vehicleSummary(t.vehicle, b.passengerId !== viewerId || REVEAL_REGISTRATION.includes(b.status)),
      driver: publicMember(t.driver),
    },
    passenger: publicMember(b.passenger),
    events: b.events.map((e) => ({ status: e.toStatus, at: e.createdAt.toISOString(), by: e.actorType })),
    conversationId: b.conversations[0]?.id ?? null,
    canRate:
      b.status === 'COMPLETED' && !!b.completedAt && Date.now() - b.completedAt.getTime() < 7 * 86_400_000 && !b.ratings.some((r) => r.raterId === viewerId),
  };
}

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cities: CityPolicyService,
    private readonly chat: ChatService,
    private readonly ratings: RatingsService,
    private readonly realtime: RealtimeService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BookingsService.name);
  }

  private async load(bookingId: string, viewerId: string): Promise<BookingRow> {
    const b = await this.prisma.booking.findFirst({
      where: { id: bookingId, OR: [{ passengerId: viewerId }, { trip: { driverId: viewerId } }] },
      include: BOOKING_INCLUDE,
    });
    if (!b) throw notFound();
    return b;
  }

  async get(viewerId: string, bookingId: string): Promise<BookingView> {
    return toBookingView(await this.load(bookingId, viewerId), viewerId);
  }

  async listMine(passengerId: string, when: 'upcoming' | 'past'): Promise<BookingView[]> {
    const rows = await this.prisma.booking.findMany({
      where:
        when === 'upcoming'
          ? { passengerId, status: { in: LIVE }, trip: upcomingTripWhere() }
          : { passengerId, OR: [{ status: { notIn: LIVE } }, { trip: pastTripWhere() }] },
      include: BOOKING_INCLUDE,
      orderBy: { trip: { departureAt: when === 'upcoming' ? 'asc' : 'desc' } },
      take: 50,
    });
    return rows.map((b) => toBookingView(b, passengerId));
  }

  /** A passenger requests seats on a trip they found through search. */
  async create(passengerId: string, body: CreateBookingBody): Promise<BookingView> {
    const match = await this.prisma.rideMatch.findFirst({
      where: { id: body.matchId, rideRequest: { passengerId } },
      include: {
        rideRequest: { select: { originLabel: true, destinationLabel: true } },
        trip: { include: { city: { include: { policy: true } }, rideOffer: { select: { autoAccept: true, autoAcceptMinRating: true } } } },
      },
    });
    if (!match) throw new NotFoundException({ code: 'MATCH_NOT_FOUND', message: 'This ride is no longer available. Search again.' });
    const trip = match.trip;
    const passenger = await this.prisma.user.findUniqueOrThrow({
      where: { id: passengerId },
      select: { isPilotParticipant: true, status: true, profile: { select: { ratingAverage: true, ratingCount: true } } },
    });
    if (!passenger.profile) throw new UnprocessableEntityException({ code: 'PROFILE_INCOMPLETE', message: 'Finish your profile first' });
    const policy = this.cities.assertRideSharingOpen(trip.city, passenger.isPilotParticipant);
    if (trip.status !== 'SCHEDULED' || trip.departureAt <= new Date()) {
      throw new ConflictException({ code: 'TRIP_UNAVAILABLE', message: 'This ride is no longer taking bookings' });
    }
    if (trip.driverId === passengerId) throw new UnprocessableEntityException({ code: 'OWN_TRIP', message: 'You can’t book your own ride' });
    if (trip.seatsTotal - trip.seatsBooked < body.seats) throw new ConflictException({ code: 'NO_SEATS_LEFT', message: 'Not enough seats left on this ride' });

    const sharedMeters = Math.max(0, trip.routeDistanceMeters * this.sharedFraction(match, trip));
    const breakdown =
      policy.costSharingEnabled && trip.contributionPerSeat !== null
        ? bookingContribution(Number(trip.contributionPerSeat), trip.routeDistanceMeters, sharedMeters, body.seats, policy.costShareRoundTo)
        : null;
    const expiresAt = new Date(Math.min(Date.now() + policy.requestExpiryMinutes * 60_000, trip.departureAt.getTime() - 5 * 60_000));

    const offer = trip.rideOffer;
    const autoAccept =
      offer.autoAccept &&
      (offer.autoAcceptMinRating === null || (passenger.profile.ratingCount > 0 && Number(passenger.profile.ratingAverage) >= Number(offer.autoAcceptMinRating)));

    let bookingId: string;
    try {
      bookingId = await this.prisma.$transaction(async (tx) => {
        const created = await tx.booking.create({
          data: {
            tripId: trip.id,
            passengerId,
            rideMatchId: match.id,
            seats: body.seats,
            status: 'DRAFT',
            pickupLabel: `Near ${match.rideRequest.originLabel}`.slice(0, 120),
            pickupLat: match.pickupLat,
            pickupLng: match.pickupLng,
            dropoffLabel: `Near ${match.rideRequest.destinationLabel}`.slice(0, 120),
            dropoffLat: match.dropoffLat,
            dropoffLng: match.dropoffLng,
            estimatedDistanceMeters: Math.round(sharedMeters),
            contributionAmount: breakdown?.total ?? null,
            contributionBreakdown: breakdown ? (breakdown as unknown as Prisma.InputJsonValue) : undefined,
            currency: trip.currency,
            messageToDriver: body.message,
            expiresAt,
          },
        });
        await transitionBooking(tx, { bookingId: created.id, to: 'REQUESTED', actor: 'PASSENGER', actorUserId: passengerId });
        if (autoAccept) await this.acceptInTx(tx, created.id, 'SYSTEM', null, trip.driverId, passengerId, trip.id, breakdown === null);
        return created.id;
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002' || /bookings_one_active_per_passenger_trip/.test(String((err as Error).message))) {
        throw new ConflictException({ code: 'ALREADY_BOOKED', message: 'You already have a booking on this ride' });
      }
      throw err;
    }
    this.notify(bookingId, trip.driverId, passengerId);
    return this.get(passengerId, bookingId);
  }

  private sharedFraction(match: { pickupLat: number; pickupLng: number; dropoffLat: number; dropoffLng: number }, trip: { originLat: number; originLng: number; destinationLat: number; destinationLng: number }): number {
    const total = Math.hypot(trip.destinationLat - trip.originLat, trip.destinationLng - trip.originLng) || 1;
    const shared = Math.hypot(match.dropoffLat - match.pickupLat, match.dropoffLng - match.pickupLng);
    return Math.min(1, shared / total);
  }

  /** Acceptance reserves the seats; with no money involved the booking is confirmed immediately. */
  private async acceptInTx(tx: Prisma.TransactionClient, bookingId: string, actor: 'DRIVER' | 'SYSTEM', actorUserId: string | null, driverId: string, passengerId: string, tripId: string, autoConfirm: boolean) {
    await transitionBooking(tx, { bookingId, to: 'ACCEPTED', actor, actorUserId });
    if (autoConfirm) await transitionBooking(tx, { bookingId, to: 'CONFIRMED', actor: 'SYSTEM', metadata: { reason: 'no_contribution' } });
    await this.chat.openForBooking(tx, bookingId, passengerId, driverId, tripId);
  }

  async accept(driverId: string, bookingId: string): Promise<BookingView> {
    const b = await this.load(bookingId, driverId);
    if (b.trip.driverId !== driverId) throw notFound();
    await this.prisma.$transaction((tx) => this.acceptInTx(tx, bookingId, 'DRIVER', driverId, driverId, b.passengerId, b.tripId, b.contributionAmount === null));
    this.notify(bookingId, driverId, b.passengerId);
    return this.get(driverId, bookingId);
  }

  async reject(driverId: string, bookingId: string, note: string | null): Promise<BookingView> {
    const b = await this.load(bookingId, driverId);
    if (b.trip.driverId !== driverId) throw notFound();
    if (b.status !== 'REQUESTED') throw new ConflictException({ code: 'INVALID_BOOKING_STATE', message: 'Only pending requests can be declined' });
    await this.prisma.$transaction((tx) =>
      transitionBooking(tx, { bookingId, to: 'CANCELLED', actor: 'DRIVER', actorUserId: driverId, cancellation: { reason: 'DRIVER_REJECTED', note } }),
    );
    this.notify(bookingId, driverId, b.passengerId);
    return this.get(driverId, bookingId);
  }

  /** The passenger agrees to the contribution shown. */
  async confirm(passengerId: string, bookingId: string): Promise<BookingView> {
    const b = await this.load(bookingId, passengerId);
    if (b.passengerId !== passengerId) throw notFound();
    await this.prisma.$transaction((tx) => transitionBooking(tx, { bookingId, to: 'CONFIRMED', actor: 'PASSENGER', actorUserId: passengerId }));
    this.notify(bookingId, b.trip.driverId, passengerId);
    return this.get(passengerId, bookingId);
  }

  async cancel(userId: string, bookingId: string, body: CancelBookingBody): Promise<BookingView> {
    const b = await this.load(bookingId, userId);
    const asPassenger = b.passengerId === userId;
    const allowed = asPassenger ? PASSENGER_CANCEL_REASONS : DRIVER_CANCEL_REASONS;
    if (!allowed.includes(body.reason)) throw new UnprocessableEntityException({ code: 'INVALID_REASON', message: 'Choose a different reason' });
    if (body.reason === 'PASSENGER_NO_SHOW' && b.status !== 'DRIVER_ARRIVED') {
      throw new ForbiddenException({ code: 'NOT_ARRIVED', message: 'Mark yourself as arrived before reporting a no-show' });
    }
    if (body.reason === 'PASSENGER_NO_SHOW') {
      const arrived = [...b.events].reverse().find((e) => e.toStatus === 'DRIVER_ARRIVED');
      if (arrived && Date.now() - arrived.createdAt.getTime() < 5 * 60_000) {
        throw new ForbiddenException({ code: 'WAIT_FOR_PASSENGER', message: 'Wait at least 5 minutes after arriving' });
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await transitionBooking(tx, {
        bookingId,
        to: 'CANCELLED',
        actor: asPassenger ? 'PASSENGER' : 'DRIVER',
        actorUserId: userId,
        cancellation: { reason: body.reason, note: body.note },
      });
      await this.chat.system(tx, bookingId, asPassenger ? 'The passenger cancelled this booking.' : 'The driver cancelled this booking.');
    });
    await this.ratings.recomputeReliability(userId).catch(() => undefined);
    this.notify(bookingId, b.trip.driverId, b.passengerId);
    return this.get(userId, bookingId);
  }

  /**
   * Job: requests nobody answered, and accepted bookings never confirmed, expire. Expiring an
   * accepted booking releases its seats.
   */
  async expireStale(now = new Date()): Promise<number> {
    const stale = await this.prisma.booking.findMany({
      where: {
        OR: [
          { status: 'REQUESTED', expiresAt: { lt: now } },
          { status: 'ACCEPTED', trip: { departureAt: { lt: new Date(now.getTime() + 10 * 60_000) } } },
        ],
      },
      select: { id: true, passengerId: true, trip: { select: { driverId: true } } },
      take: 500,
    });
    let n = 0;
    for (const s of stale) {
      try {
        await this.prisma.$transaction((tx) => transitionBooking(tx, { bookingId: s.id, to: 'EXPIRED', actor: 'SYSTEM' }));
        this.notify(s.id, s.trip.driverId, s.passengerId);
        n++;
      } catch (err) {
        // Someone acted on it at the same moment; their change wins.
        this.logger.info({ bookingId: s.id, err: (err as Error).message }, 'Skipped expiring booking');
      }
    }
    return n;
  }

  private notify(bookingId: string, driverId: string, passengerId: string): void {
    for (const id of [driverId, passengerId]) this.realtime.toUser(id, 'booking.updated', { bookingId });
  }
}
