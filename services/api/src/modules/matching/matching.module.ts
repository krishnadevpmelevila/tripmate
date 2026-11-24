import { Module } from '@nestjs/common';
import { CitiesModule } from '../cities/cities.module.js';
import { GeoModule } from '../geo/geo.module.js';
import { MatchingController } from './matching.controller.js';
import { MatchingService } from './matching.service.js';

@Module({ imports: [GeoModule, CitiesModule], controllers: [MatchingController], providers: [MatchingService], exports: [MatchingService] })
export class MatchingModule {}
