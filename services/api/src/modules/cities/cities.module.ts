import { Module } from '@nestjs/common';
import { CitiesController } from './cities.controller.js';
import { CitiesService } from './cities.service.js';
import { CityPolicyService } from './city-policy.service.js';

@Module({ controllers: [CitiesController], providers: [CitiesService, CityPolicyService], exports: [CitiesService, CityPolicyService] })
export class CitiesModule {}
