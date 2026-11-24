import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { bookingContribution, haversineMeters, scoreMatch } from '@tripmate/shared';
import type { MatchResult, RidePreferences, SearchResult } from '@tripmate/types';
import type { SearchBody } from '@tripmate/validation';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { CityPolicyService } from '../cities/city-policy.service.js';
import { GeoService } from '../geo/geo.service.js';
import { MEMBER_SELECT, publicMember, vehicleSummary } from '../rides/presenters.js';

/** Candidates fetched from PostGIS; routing refinement runs for at most REFINE of them. */
const CANDIDATES = 50;
const REFINE = 10;
const MIN_SCORE = 30;
const MAX_RESULTS = 20;

interface CandidateRow {
  id: string;
  driver_id: string;
  ride_offer_id: string;
  departure_at: Date;
  departure_window_minutes: number;
  route_distance_meters: number;
  route_duration_seconds: number;
  pickup_radius_meters: number;
  max_detour_minutes: number;
  seats_free: number;
  origin_lat: number;
  origin_lng: number;
  destination_lat: number;
  destination_lng: number;
  pickup_frac: number;
  drop_frac: number;
  pickup_walk: number;
  drop_walk: number;
  pickup_lat: number;
  pickup_lng: number;
  drop_lat: number;
  drop_lng: number;
}

/**
 * Finds and ranks trips for a passenger.
 *
 * 1. PostGIS: scheduled trips in the time window whose route passes within reach of both the
 *    passenger's origin and destination, in the right order (GIST index on route_geom).
 * 2. Hard filters: seats, verification, blocks, same-gender preferences, vehicle type.
 * 3. Pickup/drop points: the nearest point on the route if within walking distance; otherwise the
 *    driver detours to the passenger, and the detour is measured with real routing (top few only).
 * 4. Score with the city's weights; keep explainable reasons.
 */
@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: GeoService,
    private readonly cities: CityPolicyService,
  ) {}

  async search(passengerId: string, body: SearchBody): Promise<SearchResult> {
    const city = await this.cities.cityAt(body.origin.lat, body.origin.lng);
    if (!city || !(await this.cities.inServiceArea(city.id, body.destination.lat, body.destination.lng))) {
      throw new UnprocessableEntityException({ code: 'OUTSIDE_SERVICE_AREA', message: 'TripMate doesn’t cover this trip yet' });
    }
    const departAt = new Date(body.departAt);
    const flexMs = body.flexibilityMinutes * 60_000;
    // A trip can reach the pickup well after it departs, so look back up to 90 minutes.
    const from = new Date(departAt.getTime() - flexMs - 90 * 60_000);
    const to = new Date(departAt.getTime() + flexMs);
    const maxWalk = body.maxWalkMeters;
    const origin = { lat: body.origin.lat, lng: body.origin.lng };
    const dest = { lat: body.destination.lat, lng: body.destination.lng };

    const rows = await this.prisma.$queryRaw<CandidateRow[]>`
      WITH o AS (SELECT ST_SetSRID(ST_MakePoint(${origin.lng}, ${origin.lat}), 4326) AS g),
           d AS (SELECT ST_SetSRID(ST_MakePoint(${dest.lng}, ${dest.lat}), 4326) AS g)
      SELECT t.id, t.driver_id, t.ride_offer_id, t.departure_at, t.departure_window_minutes,
             t.route_distance_meters, t.route_duration_seconds, t.pickup_radius_meters, t.max_detour_minutes,
             (t.seats_total - t.seats_booked)::int AS seats_free,
             t.origin_lat, t.origin_lng, t.destination_lat, t.destination_lng,
             f.pickup_frac, f.drop_frac,
             ST_Distance(t.route_geom, o.g::geography) AS pickup_walk,
             ST_Distance(t.route_geom, d.g::geography) AS drop_walk,
             ST_Y(ST_LineInterpolatePoint(t.route_geom::geometry, f.pickup_frac)) AS pickup_lat,
             ST_X(ST_LineInterpolatePoint(t.route_geom::geometry, f.pickup_frac)) AS pickup_lng,
             ST_Y(ST_LineInterpolatePoint(t.route_geom::geometry, f.drop_frac)) AS drop_lat,
             ST_X(ST_LineInterpolatePoint(t.route_geom::geometry, f.drop_frac)) AS drop_lng
      FROM trips t
      CROSS JOIN o CROSS JOIN d
      CROSS JOIN LATERAL (
        SELECT ST_LineLocatePoint(t.route_geom::geometry, o.g) AS pickup_frac,
               ST_LineLocatePoint(t.route_geom::geometry, d.g) AS drop_frac
      ) f
      JOIN users u ON u.id = t.driver_id AND u.status = 'ACTIVE'
      JOIN driver_verifications dv ON dv.user_id = t.driver_id AND dv.status = 'APPROVED'
      JOIN vehicles v ON v.id = t.vehicle_id AND v.verification_status = 'APPROVED'
      WHERE t.city_id = ${city.id}::uuid
        AND t.status = 'SCHEDULED'
        AND t.departure_at BETWEEN ${from} AND ${to}
        AND t.departure_at > now()
        AND t.seats_total - t.seats_booked >= ${body.seats}
        AND t.driver_id <> ${passengerId}::uuid
        AND (${body.vehicleType}::text IS NULL OR v.type::text = ${body.vehicleType}::text)
        AND ST_DWithin(t.route_geom, o.g::geography, GREATEST(t.pickup_radius_meters, ${maxWalk}))
        AND ST_DWithin(t.route_geom, d.g::geography, GREATEST(t.pickup_radius_meters, ${maxWalk}))
        AND f.drop_frac > f.pickup_frac
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
          WHERE (b.blocker_id = t.driver_id AND b.blocked_id = ${passengerId}::uuid)
             OR (b.blocker_id = ${passengerId}::uuid AND b.blocked_id = t.driver_id))
        AND NOT EXISTS (
          SELECT 1 FROM bookings bk
          WHERE bk.trip_id = t.id AND bk.passenger_id = ${passengerId}::uuid AND bk.status NOT IN ('CANCELLED', 'EXPIRED'))
      ORDER BY abs(extract(epoch FROM (t.departure_at + (f.pickup_frac * t.route_duration_seconds) * interval '1 second' - ${departAt}::timestamptz)))
      LIMIT ${CANDIDATES}`;

    const passenger = await this.prisma.user.findUniqueOrThrow({ where: { id: passengerId }, select: { profile: { select: { gender: true, sameGenderRidesOnly: true } } } });
    const tripIds = rows.map((r) => r.id);
    const trips = await this.prisma.trip.findMany({
      where: { id: { in: tripIds } },
      include: {
        vehicle: true,
        rideOffer: { select: { preferences: true } },
        driver: { select: { ...MEMBER_SELECT, profile: { select: { ...MEMBER_SELECT.profile.select, gender: true, sameGenderRidesOnly: true } } } },
      },
    });
    const byId = new Map(trips.map((t) => [t.id, t]));
    const weights = this.cities.matchingWeights(city.policy);
    const passengerDirect = haversineMeters(origin, dest);
    const roundTo = city.policy?.costShareRoundTo ?? 5;
    const costSharing = !!city.policy?.costSharingEnabled;

    // Gender preferences are hard filters and apply in both directions.
    const eligible = rows.filter((r) => {
      const t = byId.get(r.id);
      if (!t) return false;
      const prefs = (t.rideOffer.preferences ?? {}) as RidePreferences;
      const needsSameGender = !!passenger.profile?.sameGenderRidesOnly || !!t.driver.profile?.sameGenderRidesOnly || !!prefs.sameGenderOnly;
      if (!needsSameGender) return true;
      const a = passenger.profile?.gender;
      const b = t.driver.profile?.gender;
      return !!a && a !== 'UNDISCLOSED' && a === b;
    });

    const scored: { row: CandidateRow; result: Omit<MatchResult, 'matchId'>; detourSeconds: number; components: Record<string, number> }[] = [];
    for (const [i, r] of eligible.entries()) {
      const t = byId.get(r.id)!;
      // Walk to the route when it's close enough; otherwise the driver comes to the passenger.
      const pickupOnRoute = r.pickup_walk <= maxWalk;
      const dropOnRoute = r.drop_walk <= maxWalk;
      const pickup = pickupOnRoute ? { lat: r.pickup_lat, lng: r.pickup_lng, walk: r.pickup_walk } : { ...origin, walk: 0 };
      const drop = dropOnRoute ? { lat: r.drop_lat, lng: r.drop_lng, walk: r.drop_walk } : { ...dest, walk: 0 };

      let detourSeconds = 0;
      if (!pickupOnRoute || !dropOnRoute) {
        if (i >= REFINE) continue; // detours are only measured for the closest-in-time candidates
        const tripStart = { lat: r.origin_lat, lng: r.origin_lng };
        const tripEnd = { lat: r.destination_lat, lng: r.destination_lng };
        const via = await this.geo.via([tripStart, pickup, drop, tripEnd]);
        detourSeconds = Math.max(0, via.durationSeconds - r.route_duration_seconds);
        if (detourSeconds > r.max_detour_minutes * 60) continue;
      }

      const pickupEta = new Date(r.departure_at.getTime() + (r.pickup_frac * r.route_duration_seconds + (pickupOnRoute ? 0 : detourSeconds / 2)) * 1000);
      const dropEta = new Date(r.departure_at.getTime() + (r.drop_frac * r.route_duration_seconds + detourSeconds) * 1000);
      const sharedMeters = Math.max(0, (r.drop_frac - r.pickup_frac) * r.route_distance_meters);
      const score = scoreMatch(
        {
          passengerDirectMeters: passengerDirect,
          sharedRouteMeters: sharedMeters,
          timeDeltaMinutes: (pickupEta.getTime() - departAt.getTime()) / 60_000,
          timeToleranceMinutes: body.flexibilityMinutes + r.departure_window_minutes,
          detourSeconds,
          maxDetourSeconds: r.max_detour_minutes * 60,
          pickupWalkMeters: pickup.walk,
          dropoffWalkMeters: drop.walk,
          maxWalkMeters: maxWalk,
          reliability: Number(t.driver.profile?.reliabilityScore ?? 100),
        },
        weights,
      );
      if (score.score < MIN_SCORE) continue;
      if (Math.abs(pickupEta.getTime() - departAt.getTime()) > (body.flexibilityMinutes + r.departure_window_minutes) * 60_000) continue;

      const contribution =
        costSharing && t.contributionPerSeat !== null
          ? { amount: bookingContribution(Number(t.contributionPerSeat), r.route_distance_meters, sharedMeters, body.seats, roundTo).total, currency: t.currency }
          : null;
      scored.push({
        row: r,
        detourSeconds,
        components: score.components,
        result: {
          tripId: r.id,
          score: score.score,
          reasons: t.driver.profile?.identityStatus === 'APPROVED' ? [...score.reasons, 'Verified driver'] : score.reasons,
          departureAt: r.departure_at.toISOString(),
          pickup: { lat: pickup.lat, lng: pickup.lng, walkMeters: Math.round(pickup.walk), eta: pickupEta.toISOString() },
          dropoff: { lat: drop.lat, lng: drop.lng, walkMeters: Math.round(drop.walk), eta: dropEta.toISOString() },
          contribution,
          seatsAvailable: r.seats_free,
          vehicle: vehicleSummary(t.vehicle, false),
          driver: publicMember(t.driver),
          route: {
            polyline: t.routePolyline,
            origin: { label: t.originLabel, lat: t.originLat, lng: t.originLng },
            destination: { label: t.destinationLabel, lat: t.destinationLat, lng: t.destinationLng },
          },
          preferences: (t.rideOffer.preferences ?? {}) as RidePreferences,
        },
      });
    }
    scored.sort((a, b) => b.result.score - a.result.score);
    const top = scored.slice(0, MAX_RESULTS);

    // Persist the request and matches: bookings reference a match, and analytics need them.
    const persisted = await this.prisma.$transaction(async (tx) => {
      const request = await tx.rideRequest.create({
        data: {
          passengerId,
          cityId: city.id,
          source: 'SEARCH',
          originLabel: body.origin.label,
          originLat: origin.lat,
          originLng: origin.lng,
          destinationLabel: body.destination.label,
          destinationLat: dest.lat,
          destinationLng: dest.lng,
          earliestDepartureAt: new Date(departAt.getTime() - flexMs),
          latestDepartureAt: to,
          seats: body.seats,
          vehicleType: body.vehicleType,
          maxWalkMeters: maxWalk,
          expiresAt: to,
          status: top.length ? 'MATCHED' : 'OPEN',
        },
      });
      const matches = [];
      for (const s of top) {
        matches.push(
          await tx.rideMatch.create({
            data: {
              rideRequestId: request.id,
              tripId: s.row.id,
              score: s.result.score,
              components: s.components as Prisma.InputJsonValue,
              reasons: s.result.reasons,
              pickupLat: s.result.pickup.lat,
              pickupLng: s.result.pickup.lng,
              dropoffLat: s.result.dropoff.lat,
              dropoffLng: s.result.dropoff.lng,
              pickupWalkMeters: s.result.pickup.walkMeters,
              dropoffWalkMeters: s.result.dropoff.walkMeters,
              detourSeconds: s.detourSeconds,
              routingProvider: this.geo.provider.name,
            },
            select: { id: true },
          }),
        );
      }
      return { requestId: request.id, matchIds: matches.map((m) => m.id) };
    });

    return {
      requestId: persisted.requestId,
      approximateRouting: this.geo.provider.approximate,
      results: top.map((s, i) => ({ matchId: persisted.matchIds[i]!, ...s.result })),
    };
  }
}
