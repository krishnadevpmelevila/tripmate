import { Controller, Get, Header, Param } from '@nestjs/common';
import { Public } from '../../common/auth/decorators.js';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { PublicCity } from '@tripmate/types';
import { citySlug } from '@tripmate/validation';
import { CitiesService } from './cities.service.js';

/** Public city configuration — lets clients know where TripMate operates and what is enabled. */
@Public()
@ApiTags('cities')
@Controller('cities')
export class CitiesController {
  constructor(private readonly cities: CitiesService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOkResponse({ description: 'Active cities' })
  list(): Promise<PublicCity[]> {
    return this.cities.listActive();
  }

  @Get(':slug')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOkResponse({ description: 'City configuration' })
  @ApiNotFoundResponse({ description: 'Unknown or inactive city' })
  get(@Param('slug', { schema: citySlug }) slug: string): Promise<PublicCity> {
    return this.cities.getActiveBySlug(slug);
  }
}
