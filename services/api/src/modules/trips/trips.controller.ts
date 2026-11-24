import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { DriverTrip, DriverTripSummary, LocationSample } from '@tripmate/types';
import { cancelTripBody, locationSampleBody, uuid, type CancelTripBody, type LocationSampleBody } from '@tripmate/validation';
import { z } from 'zod';
import type { AuthUser, RequestContext } from '../../common/auth/auth.types.js';
import { CurrentUser, ReqContext } from '../../common/auth/decorators.js';
import { TripsService } from './trips.service.js';

const whenQuery = z.object({ when: z.enum(['upcoming', 'past']).default('upcoming') });
const step = z.enum(['arrived', 'picked-up', 'dropped-off']);

/** Trips you drive. Passengers follow trips through their booking. */
@ApiTags('trips')
@ApiBearerAuth()
@Controller('trips')
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query({ schema: whenQuery }) q: z.infer<typeof whenQuery>): Promise<DriverTripSummary[]> {
    return this.trips.listForDriver(u.userId, q.when);
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<DriverTrip> {
    return this.trips.get(u.userId, id);
  }

  @Post(':id/start')
  @HttpCode(200)
  start(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<DriverTrip> {
    return this.trips.start(u.userId, id);
  }

  @Post(':id/complete')
  @HttpCode(200)
  complete(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<DriverTrip> {
    return this.trips.complete(u.userId, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string, @Body({ schema: cancelTripBody }) body: CancelTripBody, @ReqContext() ctx: RequestContext): Promise<DriverTrip> {
    return this.trips.cancel(u.userId, id, body, ctx);
  }

  @Post(':id/bookings/:bookingId/:step')
  @HttpCode(200)
  bookingStep(
    @CurrentUser() u: AuthUser,
    @Param('id', { schema: uuid }) id: string,
    @Param('bookingId', { schema: uuid }) bookingId: string,
    @Param('step', { schema: step }) s: z.infer<typeof step>,
  ): Promise<DriverTrip> {
    return this.trips.bookingStep(u.userId, id, bookingId, s);
  }

  /** Driver's live position. Limited to one sample every few seconds per trip. */
  @Post(':id/location')
  @HttpCode(204)
  @SkipThrottle()
  async location(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string, @Body({ schema: locationSampleBody }) body: LocationSampleBody): Promise<void> {
    await this.trips.recordLocation(u.userId, id, body);
  }

  @Get(':id/location')
  latest(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<LocationSample | null> {
    return this.trips.latestLocation(u.userId, id);
  }
}
