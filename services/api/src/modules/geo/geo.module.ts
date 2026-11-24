import { Module } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.js';
import { DevApproxProvider } from './dev.provider.js';
import { GeoController } from './geo.controller.js';
import { GeoService } from './geo.service.js';
import { PLACES_PROVIDER, ROUTING_PROVIDER } from './geo.types.js';
import { GoogleMapsProvider } from './google.provider.js';

const providerFactory = (config: AppConfig) =>
  config.get('ROUTING_PROVIDER') === 'google' ? new GoogleMapsProvider(config.get('GOOGLE_MAPS_API_KEY')!) : new DevApproxProvider();

@Module({
  controllers: [GeoController],
  providers: [
    { provide: 'GEO_IMPL', inject: [AppConfig], useFactory: providerFactory },
    { provide: ROUTING_PROVIDER, useExisting: 'GEO_IMPL' },
    { provide: PLACES_PROVIDER, useExisting: 'GEO_IMPL' },
    GeoService,
  ],
  exports: [GeoService],
})
export class GeoModule {}
