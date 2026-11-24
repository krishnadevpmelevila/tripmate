import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Place, PlaceSuggestion, ReverseGeocode, RoutePreview } from '@tripmate/types';
import { placeAutocompleteQuery, placeId, reverseGeocodeQuery, routePreviewBody, type PlaceAutocompleteQuery, type ReverseGeocodeQuery } from '@tripmate/validation';
import type { z } from 'zod';
import { GeoService } from './geo.service.js';

/** Places and routes, proxied so the Maps key never ships in the app. Signed-in users only. */
@ApiTags('geo')
@ApiBearerAuth()
@Throttle({ default: { limit: 90, ttl: 60_000 } })
@Controller()
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('places/autocomplete')
  autocomplete(@Query({ schema: placeAutocompleteQuery }) q: PlaceAutocompleteQuery): Promise<PlaceSuggestion[]> {
    return this.geo.autocomplete(q.q, {
      sessionToken: q.sessionToken,
      bias: q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : undefined,
      regionCode: 'IN',
    });
  }

  /** Declared before places/:placeId so "reverse" isn't taken for a place ID. */
  @Get('places/reverse')
  reverse(@Query({ schema: reverseGeocodeQuery }) q: ReverseGeocodeQuery): Promise<ReverseGeocode> {
    return this.geo.reverse({ lat: q.lat, lng: q.lng });
  }

  @Get('places/:placeId')
  place(@Param('placeId', { schema: placeId }) id: string, @Query('sessionToken') sessionToken?: string): Promise<Place> {
    return this.geo.place(id, typeof sessionToken === 'string' && sessionToken.length <= 64 ? sessionToken : undefined);
  }

  @Post('routes/preview')
  @HttpCode(200)
  preview(@Body({ schema: routePreviewBody }) body: z.infer<typeof routePreviewBody>): Promise<RoutePreview> {
    return this.geo.preview(body.origin, body.destination);
  }
}
