import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Booking } from '@tripmate/types';
import { cancelBookingBody, createBookingBody, ratingBody, uuid, type CancelBookingBody, type CreateBookingBody, type RatingBody } from '@tripmate/validation';
import { z } from 'zod';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { RatingsService } from '../ratings/ratings.service.js';
import { BookingsService } from './bookings.service.js';

const whenQuery = z.object({ when: z.enum(['upcoming', 'past']).default('upcoming') });
const rejectBody = z.object({ note: z.string().trim().max(280).nullable().default(null) });

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly ratings: RatingsService,
  ) {}

  @Post()
  create(@CurrentUser() u: AuthUser, @Body({ schema: createBookingBody }) body: CreateBookingBody): Promise<Booking> {
    return this.bookings.create(u.userId, body);
  }

  /** Your bookings as a passenger. */
  @Get()
  list(@CurrentUser() u: AuthUser, @Query({ schema: whenQuery }) q: z.infer<typeof whenQuery>): Promise<Booking[]> {
    return this.bookings.listMine(u.userId, q.when);
  }

  /** Visible to the passenger and the driver of the trip only. */
  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<Booking> {
    return this.bookings.get(u.userId, id);
  }

  @Post(':id/accept')
  @HttpCode(200)
  accept(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<Booking> {
    return this.bookings.accept(u.userId, id);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string, @Body({ schema: rejectBody }) body: z.infer<typeof rejectBody>): Promise<Booking> {
    return this.bookings.reject(u.userId, id, body.note);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  confirm(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<Booking> {
    return this.bookings.confirm(u.userId, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string, @Body({ schema: cancelBookingBody }) body: CancelBookingBody): Promise<Booking> {
    return this.bookings.cancel(u.userId, id, body);
  }

  @Post(':id/rating')
  rate(@CurrentUser() u: AuthUser, @Param('id', { schema: uuid }) id: string, @Body({ schema: ratingBody }) body: RatingBody) {
    return this.ratings.rate(u.userId, id, body);
  }
}
