import type { Place, PlaceSuggestion, RouteOption } from '@tripmate/types';
import { GeoProviderError, type LatLng, type PlacesProvider, type RoutingProvider } from './geo.types.js';

type Fetch = typeof fetch;
const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const PLACES_URL = 'https://places.googleapis.com/v1';

const waypoint = (p: LatLng) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
const seconds = (d: string | undefined) => Number((d ?? '0s').replace(/s$/, '')) || 0;

interface GoogleRoute {
  distanceMeters?: number;
  duration?: string;
  description?: string;
  polyline?: { encodedPolyline?: string };
}

/**
 * Google Maps Platform: Routes API (computeRoutes) and Places API (New).
 * The key stays on the server; clients never call Google directly.
 */
export class GoogleMapsProvider implements RoutingProvider, PlacesProvider {
  readonly name = 'google';
  readonly approximate = false;

  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  private async post<T>(url: string, body: unknown, fieldMask: string): Promise<T> {
    const res = await this.fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.apiKey, 'X-Goog-FieldMask': fieldMask },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new GeoProviderError('google', `Google ${new URL(url).pathname} returned ${res.status}`);
    return (await res.json()) as T;
  }

  async routes(origin: LatLng, destination: LatLng, opts: { alternatives?: boolean; departAt?: Date } = {}): Promise<RouteOption[]> {
    const data = await this.post<{ routes?: GoogleRoute[] }>(
      ROUTES_URL,
      {
        origin: waypoint(origin),
        destination: waypoint(destination),
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
        computeAlternativeRoutes: opts.alternatives ?? true,
        polylineEncoding: 'ENCODED_POLYLINE',
        ...(opts.departAt && opts.departAt > new Date() ? { departureTime: opts.departAt.toISOString() } : {}),
      },
      'routes.distanceMeters,routes.duration,routes.description,routes.polyline.encodedPolyline',
    );
    return (data.routes ?? [])
      .filter((r) => r.polyline?.encodedPolyline)
      .slice(0, 3)
      .map((r, index) => ({
        index,
        polyline: r.polyline!.encodedPolyline!,
        distanceMeters: r.distanceMeters ?? 0,
        durationSeconds: seconds(r.duration),
        summary: r.description ?? '',
      }));
  }

  async via(points: LatLng[]): Promise<{ distanceMeters: number; durationSeconds: number }> {
    if (points.length < 2) return { distanceMeters: 0, durationSeconds: 0 };
    const data = await this.post<{ routes?: GoogleRoute[] }>(
      ROUTES_URL,
      {
        origin: waypoint(points[0]!),
        destination: waypoint(points.at(-1)!),
        intermediates: points.slice(1, -1).map(waypoint),
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
      },
      'routes.distanceMeters,routes.duration',
    );
    const r = data.routes?.[0];
    if (!r) throw new GeoProviderError('google', 'No route found');
    return { distanceMeters: r.distanceMeters ?? 0, durationSeconds: seconds(r.duration) };
  }

  async autocomplete(query: string, opts: { sessionToken?: string; bias?: LatLng; regionCode: string }): Promise<PlaceSuggestion[]> {
    const data = await this.post<{
      suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } }; text?: { text: string } } }[];
    }>(
      `${PLACES_URL}/places:autocomplete`,
      {
        input: query,
        includedRegionCodes: [opts.regionCode.toLowerCase()],
        ...(opts.sessionToken ? { sessionToken: opts.sessionToken } : {}),
        ...(opts.bias ? { locationBias: { circle: { center: { latitude: opts.bias.lat, longitude: opts.bias.lng }, radius: 30000 } } } : {}),
      },
      'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat',
    );
    return (data.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => ({
        placeId: p.placeId,
        title: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
        subtitle: p.structuredFormat?.secondaryText?.text ?? '',
      }));
  }

  /** Places API (New) Nearby Search ranked by distance: the closest landmark within 300 m. */
  async nearest(point: LatLng): Promise<{ name: string; locality: string | null } | null> {
    const r = await this.post<{ places?: { displayName?: { text: string }; addressComponents?: { longText: string; types: string[] }[] }[] }>(
      `${PLACES_URL}/places:searchNearby`,
      {
        locationRestriction: { circle: { center: { latitude: point.lat, longitude: point.lng }, radius: 300 } },
        maxResultCount: 1,
        rankPreference: 'DISTANCE',
      },
      'places.displayName,places.addressComponents',
    );
    const p = r.places?.[0];
    if (!p?.displayName?.text) return null;
    const component = (type: string) => p.addressComponents?.find((c) => c.types.includes(type))?.longText;
    return { name: p.displayName.text, locality: component('sublocality_level_1') ?? component('locality') ?? null };
  }

  async details(placeId: string, sessionToken?: string): Promise<Place | null> {
    const url = new URL(`${PLACES_URL}/places/${encodeURIComponent(placeId)}`);
    if (sessionToken) url.searchParams.set('sessionToken', sessionToken);
    const res = await this.fetchImpl(url, {
      headers: { 'X-Goog-Api-Key': this.apiKey, 'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,addressComponents' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new GeoProviderError('google', `Google place details returned ${res.status}`);
    const p = (await res.json()) as {
      id: string;
      displayName?: { text: string };
      formattedAddress?: string;
      location?: { latitude: number; longitude: number };
      addressComponents?: { longText: string; types: string[] }[];
    };
    if (!p.location) return null;
    const component = (type: string) => p.addressComponents?.find((c) => c.types.includes(type))?.longText;
    return {
      placeId: p.id,
      name: p.displayName?.text ?? p.formattedAddress ?? 'Selected place',
      address: p.formattedAddress ?? '',
      locality: component('sublocality_level_1') ?? component('locality') ?? component('administrative_area_level_2') ?? '',
      lat: p.location.latitude,
      lng: p.location.longitude,
    };
  }
}
