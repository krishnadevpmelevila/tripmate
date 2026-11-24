import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { SearchResult } from '@tripmate/types';
import { searchBody, type SearchBody } from '@tripmate/validation';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { MatchingService } from './matching.service.js';

@ApiTags('search')
@ApiBearerAuth()
@Controller('search')
export class MatchingController {
  constructor(private readonly matching: MatchingService) {}

  /** Ranked rides for a trip, with reasons. Each search is saved so a result can be booked. */
  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  search(@CurrentUser() u: AuthUser, @Body({ schema: searchBody }) body: SearchBody): Promise<SearchResult> {
    return this.matching.search(u.userId, body);
  }
}
