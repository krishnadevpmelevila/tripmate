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
  center: { lat: number; lng: number };
  isActive: boolean;
}
