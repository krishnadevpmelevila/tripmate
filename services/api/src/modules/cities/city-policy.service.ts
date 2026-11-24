import { ForbiddenException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { DEFAULT_MATCHING_WEIGHTS, type MatchingWeights } from '@tripmate/shared';
import type { City, CityPolicy } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

export type CityWithPolicy = City & { policy: CityPolicy | null };

/**
 * Regulatory and operational rules per city. Everything regulated is off unless the city's
 * policy row turns it on — there are no hard-coded city values in feature code.
 */
@Injectable()
export class CityPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  async homeCityOf(userId: string): Promise<CityWithPolicy> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { homeCity: { include: { policy: true } } } });
    if (!user.homeCity || !user.homeCity.isActive) {
      throw new UnprocessableEntityException({ code: 'HOME_CITY_REQUIRED', message: 'Choose your city in your profile first' });
    }
    return user.homeCity;
  }

  /** The active city whose boundary contains this point, or null. */
  async cityAt(lat: number, lng: number): Promise<CityWithPolicy | null> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM cities
      WHERE is_active AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography)
      LIMIT 1`;
    return rows[0] ? this.prisma.city.findUnique({ where: { id: rows[0].id }, include: { policy: true } }) : null;
  }

  async inServiceArea(cityId: string, lat: number, lng: number): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM service_areas
        WHERE city_id = ${cityId}::uuid AND is_active AND kind <> 'RESTRICTED'
          AND ST_Covers(area, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography)
      ) AS ok`;
    return rows[0]?.ok ?? false;
  }

  /** Throws unless ride sharing is open to this user in this city. */
  assertRideSharingOpen(city: CityWithPolicy, isPilotParticipant: boolean): CityPolicy {
    const policy = city.policy;
    if (!policy || policy.bookingMode === 'DISABLED') {
      throw new ForbiddenException({ code: 'RIDE_SHARING_NOT_OPEN', message: `Ride sharing isn’t open in ${city.name} yet` });
    }
    if (policy.bookingMode === 'PILOT' && !isPilotParticipant) {
      throw new ForbiddenException({ code: 'PILOT_ONLY', message: `Ride sharing in ${city.name} is limited to pilot members for now` });
    }
    return policy;
  }

  matchingWeights(policy: CityPolicy | null): MatchingWeights {
    const w = policy?.matchingWeights as Partial<MatchingWeights> | null;
    return { ...DEFAULT_MATCHING_WEIGHTS, ...w };
  }

  /** Per-km running-cost cap for a vehicle type, or null when cost sharing is off. */
  costShareMaxPerKm(policy: CityPolicy | null, vehicleType: 'CAR' | 'BIKE'): number | null {
    if (!policy?.costSharingEnabled) return null;
    const cap = vehicleType === 'CAR' ? policy.costShareMaxPerKmCar : policy.costShareMaxPerKmBike;
    return cap === null ? null : Number(cap);
  }
}
