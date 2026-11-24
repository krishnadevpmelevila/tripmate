import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { RideOffer } from '@tripmate/types';
import { createRideOfferBody, uuid, type CreateRideOfferBody } from '@tripmate/validation';
import type { AuthUser, RequestContext } from '../../common/auth/auth.types.js';
import { CurrentUser, ReqContext } from '../../common/auth/decorators.js';
import { RidesService } from './rides.service.js';

@ApiTags('ride-offers')
@ApiBearerAuth()
@Controller('ride-offers')
export class RidesController {
  constructor(private readonly rides: RidesService) {}

  @Post()
  create(@CurrentUser() u: AuthUser, @Body({ schema: createRideOfferBody }) body: CreateRideOfferBody, @ReqContext() ctx: RequestContext): Promise<RideOffer> {
    return this.rides.create(u.userId, body, ctx);
  }

  @Get()
  list(@CurrentUser() u: AuthUser): Promise<RideOffer[]> {
    return this.rides.list(u.userId);
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<RideOffer> {
    return this.rides.view(u.userId, id);
  }

  @Post(':id/pause')
  @HttpCode(200)
  pause(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string, @ReqContext() ctx: RequestContext): Promise<RideOffer> {
    return this.rides.setStatus(u.userId, id, 'PAUSED', ctx);
  }

  @Post(':id/resume')
  @HttpCode(200)
  resume(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string, @ReqContext() ctx: RequestContext): Promise<RideOffer> {
    return this.rides.setStatus(u.userId, id, 'ACTIVE', ctx);
  }

  /** Ends the ride. Upcoming trips with bookings stay until you cancel them (passengers are told). */
  @Delete(':id')
  end(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string, @ReqContext() ctx: RequestContext): Promise<RideOffer> {
    return this.rides.setStatus(u.userId, id, 'ENDED', ctx);
  }
}
