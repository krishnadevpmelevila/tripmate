import { Injectable, NotFoundException } from '@nestjs/common';
import type { PublicCity } from '@tripmate/types';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { City, CityPolicy } from '../../generated/prisma/client.js';

export function toPublicCity(city: City & { policy: CityPolicy | null }): PublicCity {
  return {
    id: city.id,
    slug: city.slug,
    name: city.name,
    state: city.state,
    countryCode: city.countryCode,
    timezone: city.timezone,
    currency: city.currency,
    locales: city.locales,
    supportedVehicleTypes: city.supportedVehicleTypes,
    // No policy row means nothing has been cleared: bookings stay disabled.
    bookingMode: city.policy?.bookingMode ?? 'DISABLED',
    costSharing: city.policy?.costSharingEnabled
      ? {
          maxPerKmCar: city.policy.costShareMaxPerKmCar === null ? null : Number(city.policy.costShareMaxPerKmCar),
          maxPerKmBike: city.policy.costShareMaxPerKmBike === null ? null : Number(city.policy.costShareMaxPerKmBike),
          roundTo: city.policy.costShareRoundTo,
        }
      : null,
    bikePoolingEnabled: city.policy?.bikePoolingEnabled ?? false,
    center: { lat: city.centerLat, lng: city.centerLng },
    isActive: city.isActive,
  };
}

@Injectable()
export class CitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(): Promise<PublicCity[]> {
    const cities = await this.prisma.city.findMany({
      where: { isActive: true },
      include: { policy: true },
      orderBy: { name: 'asc' },
    });
    return cities.map(toPublicCity);
  }

  async getActiveBySlug(slug: string): Promise<PublicCity> {
    const city = await this.prisma.city.findFirst({
      where: { slug, isActive: true },
      include: { policy: true },
    });
    if (!city) throw new NotFoundException({ code: 'CITY_NOT_FOUND', message: 'City not found' });
    return toPublicCity(city);
  }
}
