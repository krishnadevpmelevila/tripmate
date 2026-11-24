import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { CitiesModule } from '../cities/cities.module.js';
import { RatingsModule } from '../ratings/ratings.module.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';

@Module({ imports: [CitiesModule, ChatModule, RatingsModule], controllers: [BookingsController], providers: [BookingsService], exports: [BookingsService] })
export class BookingsModule {}
