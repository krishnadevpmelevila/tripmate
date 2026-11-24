import type { Place, PlaceSuggestion, RouteOption } from '@tripmate/types';

export interface LatLng {
  lat: number;
  lng: number;
}

export const ROUTING_PROVIDER = Symbol('ROUTING_PROVIDER');
export const PLACES_PROVIDER = Symbol('PLACES_PROVIDER');

export interface RoutingProvider {
  readonly name: string;
  /** True when results are estimates, not road routing. Never allowed in production. */
  readonly approximate: boolean;
  routes(origin: LatLng, destination: LatLng, opts?: { alternatives?: boolean; departAt?: Date }): Promise<RouteOption[]>;
  /** Driving distance/time through the given points in order. */
  via(points: LatLng[]): Promise<{ distanceMeters: number; durationSeconds: number }>;
}

export interface PlacesProvider {
  readonly name: string;
  autocomplete(query: string, opts: { sessionToken?: string; bias?: LatLng; regionCode: string }): Promise<PlaceSuggestion[]>;
  details(placeId: string, sessionToken?: string): Promise<Place | null>;
  /** The nearest named place to a point, or null when nothing useful is close by. */
  nearest(point: LatLng): Promise<{ name: string; locality: string | null } | null>;
}

export class GeoProviderError extends Error {
  constructor(
    readonly provider: string,
    message: string,
  ) {
    super(message);
    this.name = 'GeoProviderError';
  }
}
