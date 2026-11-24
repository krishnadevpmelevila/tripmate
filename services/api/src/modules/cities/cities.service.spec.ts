import { toPublicCity } from './cities.service.js';

const city = {
  id: '0190-city',
  slug: 'kochi',
  name: 'Kochi',
  state: 'Kerala',
  countryCode: 'IN',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  locales: ['en-IN', 'ml-IN'],
  supportedVehicleTypes: ['CAR', 'BIKE'],
  centerLat: 10.0159,
  centerLng: 76.3419,
  boundaryGeoJson: {},
  isActive: true,
  launchedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as const;

describe('toPublicCity', () => {
  it('exposes only public fields', () => {
    const out = toPublicCity({ ...city, policy: null } as never);
    expect(out).not.toHaveProperty('boundaryGeoJson');
    expect(out.center).toEqual({ lat: 10.0159, lng: 76.3419 });
  });

  it('treats a missing policy as bookings disabled', () => {
    expect(toPublicCity({ ...city, policy: null } as never).bookingMode).toBe('DISABLED');
  });

  it('exposes cost-sharing caps only when cost sharing is on', () => {
    expect(toPublicCity({ ...city, policy: { bookingMode: 'PILOT', costSharingEnabled: false } } as never).costSharing).toBeNull();
    const on = toPublicCity({ ...city, policy: { bookingMode: 'PILOT', costSharingEnabled: true, costShareMaxPerKmCar: '8.00', costShareMaxPerKmBike: null, costShareRoundTo: 5 } } as never);
    expect(on.costSharing).toEqual({ maxPerKmCar: 8, maxPerKmBike: null, roundTo: 5 });
  });

  it('reflects the configured booking mode', () => {
    expect(toPublicCity({ ...city, policy: { bookingMode: 'PILOT' } } as never).bookingMode).toBe(
      'PILOT',
    );
  });
});
