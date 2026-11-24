import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { RatingsModule } from '../ratings/ratings.module.js';
import { TripsController } from './trips.controller.js';
import { TripsService } from './trips.service.js';

@Module({ imports: [ChatModule, RatingsModule], controllers: [TripsController], providers: [TripsService], exports: [TripsService] })
export class TripsModule {}
