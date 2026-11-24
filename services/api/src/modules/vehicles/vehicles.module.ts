import { Module } from '@nestjs/common';
import { VerificationModule } from '../verification/verification.module.js';
import { VehiclesController } from './vehicles.controller.js';
import { VehiclesService } from './vehicles.service.js';

@Module({ imports: [VerificationModule], controllers: [VehiclesController], providers: [VehiclesService] })
export class VehiclesModule {}
