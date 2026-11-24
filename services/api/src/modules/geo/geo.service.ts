import { Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { Place, PlaceSuggestion, ReverseGeocode, RouteOption, RoutePreview } from '@tripmate/types';
import type { Redis } from 'ioredis';
import { PinoLogger } from 'nestjs-pino';
import { REDIS } from '../../infra/redis/redis.module.js';
import { PLACES_PROVIDER, ROUTING_PROVIDER, type LatLng, type PlacesProvider, type RoutingProvider } from './geo.types.js';

/** ~11 m precision: nearby requests share cache entries without mixing distinct places. */
const round = (p: LatLng) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
const ROUTE_TTL = 6 * 3600;
const PLACES_TTL = 24 * 3600;

/**
 * Routing and place search with Redis caching to keep Maps usage (and cost) down.
 * Cache failures never break requests: they fall through to the provider.
 */
@Injectable()
export class GeoService {
  constructor(
    @Inject(ROUTING_PROVIDER) private readonly routing: RoutingProvider,
    @Inject(PLACES_PROVIDER) private readonly places: PlacesProvider,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(GeoService.name);
  }

  get provider(): { name: string; approximate: boolean } {
    return { name: this.routing.name, approximate: this.routing.approximate };
  }

  private async cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    try {
      const hit = await this.redis.get(key);
      if (hit) return JSON.parse(hit) as T;
    } catch {
      /* cache unavailable */
    }
    let value: T;
    try {
      value = await load();
    } catch (err) {
      this.logger.error({ err: (err as Error).message, provider: this.routing.name }, 'Maps provider error');
      throw new ServiceUnavailableException({ code: 'MAPS_UNAVAILABLE', message: 'Maps are unavailable right now. Please try again.' });
    }
    this.redis.set(key, JSON.stringify(value), 'EX', ttl).catch(() => undefined);
    return value;
  }

  async preview(origin: LatLng, destination: LatLng): Promise<RoutePreview> {
    const routes = await this.routes(origin, destination);
    return { provider: this.routing.name, approximate: this.routing.approximate, routes };
  }

  routes(origin: LatLng, destination: LatLng): Promise<RouteOption[]> {
    return this.cached(`geo:routes:${this.routing.name}:${round(origin)}:${round(destination)}`, ROUTE_TTL, () =>
      this.routing.routes(origin, destination, { alternatives: true }),
    );
  }

  via(points: LatLng[]): Promise<{ distanceMeters: number; durationSeconds: number }> {
    return this.cached(`geo:via:${this.routing.name}:${points.map(round).join(':')}`, ROUTE_TTL, () => this.routing.via(points));
  }

  autocomplete(q: string, opts: { sessionToken?: string; bias?: LatLng; regionCode: string }): Promise<PlaceSuggestion[]> {
    const key = `geo:ac:${this.places.name}:${opts.regionCode}:${q.trim().toLowerCase()}:${opts.bias ? round(opts.bias) : '-'}`;
    return this.cached(key, PLACES_TTL, () => this.places.autocomplete(q.trim(), opts));
  }

  /** Rounded to ~110 m for the cache: neighbours share a label and Maps cost stays flat. */
  async reverse(point: LatLng): Promise<ReverseGeocode> {
    const key = `geo:rev:${this.places.name}:${point.lat.toFixed(3)},${point.lng.toFixed(3)}`;
    const near = await this.cached(key, PLACES_TTL, () => this.places.nearest(point));
    return near ? { label: `Near ${near.name}`, locality: near.locality } : { label: 'Pinned location', locality: null };
  }

  async place(placeId: string, sessionToken?: string): Promise<Place> {
    const place = await this.cached(`geo:place:${this.places.name}:${placeId}`, PLACES_TTL, () => this.places.details(placeId, sessionToken));
    if (!place) throw new NotFoundException({ code: 'PLACE_NOT_FOUND', message: 'Place not found' });
    return place;
  }
}
