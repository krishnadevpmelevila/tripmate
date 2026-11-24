import type { BookingMode, VehicleType } from './enums.js';

/** Public, non-sensitive view of a city's configuration (GET /cities). */
export interface PublicCity {
  id: string;
  slug: string;
  name: string;
  state: string;
  countryCode: string;
  timezone: string;
  currency: string;
  locales: string[];
  supportedVehicleTypes: VehicleType[];
  bookingMode: BookingMode;
  /** Cost-sharing rules, so apps can show the most a driver may ask. Null when cost sharing is off. */
  costSharing: { maxPerKmCar: number | null; maxPerKmBike: number | null; roundTo: number } | null;
  bikePoolingEnabled: boolean;
  center: { lat: number; lng: number };
  isActive: boolean;
}
