import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { maxContributionPerSeat } from '@tripmate/shared';
import type { DriverTripSummary, RideOffer as RideOfferView, RidePreferences } from '@tripmate/types';
import type { CreateRideOfferBody } from '@tripmate/validation';
import { PinoLogger } from 'nestjs-pino';
import type { RequestContext } from '../../common/auth/auth.types.js';
import type { Prisma, RideOffer, Vehicle } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CityPolicyService } from '../cities/city-policy.service.js';
import { GeoService } from '../geo/geo.service.js';
import { VerificationService } from '../verification/verification.service.js';
import { MIN_LEAD_MINUTES, dateFromDb, dateToDb, timeFromDb, timeToDb, upcomingDepartures } from './occurrences.js';
import { vehicleSummary } from './presenters.js';

const MAX_ACTIVE_OFFERS = 10;
const MAX_ONE_OFF_DAYS_AHEAD = 30;
const MAX_RECURRENCE_DAYS = 180;
const offerNotFound = () => new NotFoundException({ code: 'RIDE_OFFER_NOT_FOUND', message: 'Ride not found' });

type Db = Prisma.TransactionClient | PrismaService;

@Injectable()
export class RidesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: GeoService,
    private readonly cities: CityPolicyService,
    private readonly verification: VerificationService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RidesService.name);
  }

  async create(driverId: string, body: CreateRideOfferBody, ctx: RequestContext): Promise<RideOfferView> {
    const driver = await this.prisma.user.findUniqueOrThrow({ where: { id: driverId }, select: { isPilotParticipant: true } });
    const city = await this.cities.homeCityOf(driverId);
    const policy = this.cities.assertRideSharingOpen(city, driver.isPilotParticipant);

    const overview = await this.verification.overview(driverId);
    if (!overview.canOfferRides) {
      throw new ForbiddenException({ code: 'DRIVER_NOT_VERIFIED', message: 'Finish verification before offering rides' });
    }
    const vehicle = await this.prisma.vehicle.findFirst({ where: { id: body.vehicleId, ownerId: driverId, deletedAt: null } });
    if (!vehicle) throw new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });
    if (vehicle.verificationStatus !== 'APPROVED') {
      throw new ForbiddenException({ code: 'VEHICLE_NOT_VERIFIED', message: 'This vehicle isn’t verified yet' });
    }
    if (vehicle.type === 'BIKE' && !policy.bikePoolingEnabled) {
      throw new ForbiddenException({ code: 'BIKE_POOLING_UNAVAILABLE', message: `Bike pooling isn’t available in ${city.name} yet` });
    }
    const maxSeats = Math.min(vehicle.seatCapacity, vehicle.type === 'CAR' ? policy.maxSeatsCar : policy.maxSeatsBike);
    if (body.seatsOffered > maxSeats) {
      throw new UnprocessableEntityException({ code: 'TOO_MANY_SEATS', message: `You can offer up to ${maxSeats} seat${maxSeats === 1 ? '' : 's'}` });
    }
    if (body.pickupRadiusMeters > policy.maxPickupRadiusMeters || body.maxDetourMinutes > policy.maxDetourMinutes) {
      throw new UnprocessableEntityException({ code: 'OUTSIDE_POLICY', message: 'Pickup distance or detour is above what’s allowed in your city' });
    }
    for (const [label, p] of [['start', body.origin], ['end', body.destination]] as const) {
      if (!(await this.cities.inServiceArea(city.id, p.lat, p.lng))) {
        throw new UnprocessableEntityException({ code: 'OUTSIDE_SERVICE_AREA', message: `The ${label} point is outside the ${city.name} service area` });
      }
    }

    const route = (await this.geo.routes(body.origin, body.destination))[body.routeIndex];
    if (!route) throw new UnprocessableEntityException({ code: 'ROUTE_NOT_FOUND', message: 'We couldn’t find that route. Try again.' });

    let contribution: number | null = null;
    if (body.contributionPerSeat !== null && body.contributionPerSeat > 0) {
      const perKm = this.cities.costShareMaxPerKm(policy, vehicle.type);
      if (perKm === null) {
        throw new UnprocessableEntityException({ code: 'COST_SHARING_DISABLED', message: `Cost sharing isn’t enabled in ${city.name} yet` });
      }
      const cap = maxContributionPerSeat({ maxPerKm: perKm, routeMeters: route.distanceMeters, seatsOffered: body.seatsOffered, roundTo: policy.costShareRoundTo });
      if (body.contributionPerSeat > cap) {
        throw new UnprocessableEntityException({
          code: 'CONTRIBUTION_ABOVE_CAP',
          message: `The most you can ask is ₹${cap} per seat for this route`,
          details: { maxPerSeat: cap },
        });
      }
      contribution = body.contributionPerSeat;
    }

    const now = new Date();
    const schedule = body.schedule;
    if (schedule.type === 'ONE_OFF') {
      const at = new Date(schedule.departureAt);
      if (at.getTime() < now.getTime() + MIN_LEAD_MINUTES * 60_000 || at.getTime() > now.getTime() + MAX_ONE_OFF_DAYS_AHEAD * 86_400_000) {
        throw new UnprocessableEntityException({ code: 'INVALID_DEPARTURE', message: `Choose a time between ${MIN_LEAD_MINUTES} minutes and ${MAX_ONE_OFF_DAYS_AHEAD} days from now` });
      }
      await this.assertNoOverlap(this.prisma, driverId, at, route.durationSeconds);
    } else {
      const end = schedule.endDate ?? null;
      if (end && (end < schedule.startDate || dateToDb(end).getTime() - dateToDb(schedule.startDate).getTime() > MAX_RECURRENCE_DAYS * 86_400_000)) {
        throw new UnprocessableEntityException({ code: 'INVALID_SCHEDULE', message: `A repeating ride can run for up to ${MAX_RECURRENCE_DAYS} days` });
      }
    }

    const active = await this.prisma.rideOffer.count({ where: { driverId, status: 'ACTIVE' } });
    if (active >= MAX_ACTIVE_OFFERS) throw new ConflictException({ code: 'RIDE_OFFER_LIMIT', message: `You can have up to ${MAX_ACTIVE_OFFERS} active rides` });

    const offer = await this.prisma.$transaction(async (tx) => {
      const created = await tx.rideOffer.create({
        data: {
          driverId,
          vehicleId: vehicle.id,
          cityId: city.id,
          originLabel: body.origin.label,
          originLat: body.origin.lat,
          originLng: body.origin.lng,
          destinationLabel: body.destination.label,
          destinationLat: body.destination.lat,
          destinationLng: body.destination.lng,
          routePolyline: route.polyline,
          routeDistanceMeters: route.distanceMeters,
          routeDurationSeconds: route.durationSeconds,
          isRecurring: schedule.type === 'RECURRING',
          departureAt: schedule.type === 'ONE_OFF' ? new Date(schedule.departureAt) : null,
          recurrenceDays: schedule.type === 'RECURRING' ? schedule.days : [],
          departureTimeLocal: schedule.type === 'RECURRING' ? timeToDb(schedule.departureTime) : null,
          recurrenceStartDate: schedule.type === 'RECURRING' ? dateToDb(schedule.startDate) : null,
          recurrenceEndDate: schedule.type === 'RECURRING' && schedule.endDate ? dateToDb(schedule.endDate) : null,
          departureWindowMinutes: body.departureWindowMinutes,
          seatsOffered: body.seatsOffered,
          pickupRadiusMeters: body.pickupRadiusMeters,
          maxDetourMinutes: body.maxDetourMinutes,
          contributionPerSeat: contribution,
          currency: city.currency,
          preferences: body.preferences as Prisma.InputJsonValue,
          autoAccept: body.autoAccept,
        },
      });
      await this.materialise(tx, created, city.timezone, now);
      await this.audit.record(
        { actorType: 'USER', actorUserId: driverId, action: 'ride_offer.created', entityType: 'ride_offer', entityId: created.id, cityId: city.id, after: { recurring: created.isRecurring, seats: created.seatsOffered }, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
        tx,
      );
      return created;
    });
    return this.view(driverId, offer.id);
  }

  /** Creates trips for an offer up to the horizon. Idempotent; skips times that clash with the driver's other trips. */
  async materialise(db: Db, offer: RideOffer, timeZone: string, now = new Date()): Promise<number> {
    if (offer.status !== 'ACTIVE') return 0;
    const departures = offer.isRecurring
      ? upcomingDepartures(
          {
            days: offer.recurrenceDays,
            time: timeFromDb(offer.departureTimeLocal!),
            startDate: dateFromDb(offer.recurrenceStartDate!),
            endDate: offer.recurrenceEndDate ? dateFromDb(offer.recurrenceEndDate) : null,
          },
          timeZone,
          now,
        )
      : offer.departureAt && offer.departureAt > now
        ? [offer.departureAt]
        : [];
    let created = 0;
    for (const at of departures) {
      const exists = await db.trip.count({ where: { rideOfferId: offer.id, departureAt: at } });
      if (exists) continue;
      if (offer.isRecurring && (await this.overlaps(db, offer.driverId, at, offer.routeDurationSeconds))) {
        this.logger.info({ offerId: offer.id, at }, 'Skipped recurring trip that clashes with another trip');
        continue;
      }
      await db.trip.create({
        data: {
          rideOfferId: offer.id,
          driverId: offer.driverId,
          vehicleId: offer.vehicleId,
          cityId: offer.cityId,
          departureAt: at,
          departureWindowMinutes: offer.departureWindowMinutes,
          originLabel: offer.originLabel,
          originLat: offer.originLat,
          originLng: offer.originLng,
          destinationLabel: offer.destinationLabel,
          destinationLat: offer.destinationLat,
          destinationLng: offer.destinationLng,
          routePolyline: offer.routePolyline,
          routeDistanceMeters: offer.routeDistanceMeters,
          routeDurationSeconds: offer.routeDurationSeconds,
          pickupRadiusMeters: offer.pickupRadiusMeters,
          maxDetourMinutes: offer.maxDetourMinutes,
          seatsTotal: offer.seatsOffered,
          contributionPerSeat: offer.contributionPerSeat,
          currency: offer.currency,
        },
      });
      created++;
    }
    return created;
  }

  /** Daily job: extend every active recurring offer to the horizon. */
  async materialiseAll(now = new Date()): Promise<number> {
    const offers = await this.prisma.rideOffer.findMany({ where: { status: 'ACTIVE', isRecurring: true }, include: { city: { select: { timezone: true } } } });
    let total = 0;
    for (const o of offers) total += await this.prisma.$transaction((tx) => this.materialise(tx, o, o.city.timezone, now));
    return total;
  }

  private async overlaps(db: Db, driverId: string, at: Date, durationSeconds: number): Promise<boolean> {
    const margin = (durationSeconds + 15 * 60) * 1000;
    const clash = await db.trip.count({
      where: { driverId, status: { in: ['SCHEDULED', 'IN_PROGRESS'] }, departureAt: { gt: new Date(at.getTime() - margin), lt: new Date(at.getTime() + margin) } },
    });
    return clash > 0;
  }

  private async assertNoOverlap(db: Db, driverId: string, at: Date, durationSeconds: number): Promise<void> {
    if (await this.overlaps(db, driverId, at, durationSeconds)) {
      throw new ConflictException({ code: 'TRIP_OVERLAP', message: 'You already have a ride around that time' });
    }
  }

  async list(driverId: string): Promise<RideOfferView[]> {
    const offers = await this.prisma.rideOffer.findMany({ where: { driverId, status: { not: 'ENDED' } }, orderBy: { createdAt: 'desc' }, select: { id: true } });
    return Promise.all(offers.map((o) => this.view(driverId, o.id)));
  }

  async view(driverId: string, offerId: string): Promise<RideOfferView> {
    const o = await this.prisma.rideOffer.findFirst({
      where: { id: offerId, driverId },
      include: {
        vehicle: true,
        trips: {
          where: { departureAt: { gte: new Date(Date.now() - 6 * 3600_000) }, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } },
          orderBy: { departureAt: 'asc' },
          take: 14,
          include: { _count: { select: { bookings: { where: { status: 'REQUESTED' } } } } },
        },
      },
    });
    if (!o) throw offerNotFound();
    return toOfferView(o);
  }

  /** Pausing stops new trips; empty upcoming trips are withdrawn, booked ones stay. */
  async setStatus(driverId: string, offerId: string, status: 'ACTIVE' | 'PAUSED' | 'ENDED', ctx: RequestContext): Promise<RideOfferView> {
    const offer = await this.prisma.rideOffer.findFirst({ where: { id: offerId, driverId }, include: { city: { select: { timezone: true } } } });
    if (!offer) throw offerNotFound();
    if (offer.status === 'ENDED') throw new ConflictException({ code: 'RIDE_OFFER_ENDED', message: 'This ride has ended' });
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.rideOffer.update({ where: { id: offerId }, data: { status } });
      if (status === 'ACTIVE') {
        await this.materialise(tx, updated, offer.city.timezone);
      } else {
        await tx.trip.updateMany({
          where: { rideOfferId: offerId, status: 'SCHEDULED', departureAt: { gt: new Date() }, bookings: { none: { status: { notIn: ['CANCELLED', 'EXPIRED'] } } } },
          data: { status: 'CANCELLED', cancelledAt: new Date(), cancellationReason: 'PLANS_CHANGED', cancellationNote: status === 'ENDED' ? 'Ride ended by driver' : 'Ride paused by driver' },
        });
      }
      await this.audit.record(
        { actorType: 'USER', actorUserId: driverId, action: `ride_offer.${status.toLowerCase()}`, entityType: 'ride_offer', entityId: offerId, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
        tx,
      );
    });
    return this.view(driverId, offerId);
  }
}

type OfferWithTrips = RideOffer & {
  vehicle: Vehicle;
  trips: { id: string; departureAt: Date; status: DriverTripSummary['status']; seatsTotal: number; seatsBooked: number; _count: { bookings: number } }[];
};

export function toOfferView(o: OfferWithTrips): RideOfferView {
  return {
    id: o.id,
    status: o.status,
    isRecurring: o.isRecurring,
    origin: { label: o.originLabel, lat: o.originLat, lng: o.originLng },
    destination: { label: o.destinationLabel, lat: o.destinationLat, lng: o.destinationLng },
    departureAt: o.departureAt?.toISOString() ?? null,
    recurrenceDays: o.recurrenceDays,
    departureTime: o.departureTimeLocal ? timeFromDb(o.departureTimeLocal) : null,
    startDate: o.recurrenceStartDate ? dateFromDb(o.recurrenceStartDate) : null,
    endDate: o.recurrenceEndDate ? dateFromDb(o.recurrenceEndDate) : null,
    departureWindowMinutes: o.departureWindowMinutes,
    seatsOffered: o.seatsOffered,
    pickupRadiusMeters: o.pickupRadiusMeters,
    maxDetourMinutes: o.maxDetourMinutes,
    contributionPerSeat: o.contributionPerSeat === null ? null : { amount: Number(o.contributionPerSeat), currency: o.currency },
    preferences: (o.preferences ?? {}) as RidePreferences,
    autoAccept: o.autoAccept,
    vehicle: { id: o.vehicle.id, ...vehicleSummary(o.vehicle, true) },
    route: { polyline: o.routePolyline, distanceMeters: o.routeDistanceMeters, durationSeconds: o.routeDurationSeconds },
    upcomingTrips: o.trips.map((t) => ({
      id: t.id,
      departureAt: t.departureAt.toISOString(),
      status: t.status,
      seatsTotal: t.seatsTotal,
      seatsBooked: t.seatsBooked,
      pendingRequests: t._count.bookings,
    })),
  };
}
