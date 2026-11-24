import { Module } from '@nestjs/common';
import { CitiesModule } from '../cities/cities.module.js';
import { GeoModule } from '../geo/geo.module.js';
import { VerificationModule } from '../verification/verification.module.js';
import { RidesController } from './rides.controller.js';
import { RidesService } from './rides.service.js';

@Module({ imports: [GeoModule, CitiesModule, VerificationModule], controllers: [RidesController], providers: [RidesService], exports: [RidesService] })
export class RidesModule {}
