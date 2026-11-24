import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../infra/redis/redis.module.js';

const STEP_UP_SECONDS = 600;
const key = (sessionId: string) => `auth:step-up:${sessionId}`;

/**
 * Recent re-verification for sensitive actions (delete account, change email/phone, emergency
 * contacts). A fresh OTP marks the current session as stepped-up for 10 minutes.
 */
@Injectable()
export class StepUpService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async grant(sessionId: string): Promise<{ validForSeconds: number }> {
    await this.redis.set(key(sessionId), '1', 'EX', STEP_UP_SECONDS);
    return { validForSeconds: STEP_UP_SECONDS };
  }

  async require(sessionId: string): Promise<void> {
    if ((await this.redis.exists(key(sessionId))) !== 1) {
      throw new ForbiddenException({
        code: 'STEP_UP_REQUIRED',
        message: 'Confirm it’s you with a code sent to your phone.',
      });
    }
  }

  async consume(sessionId: string): Promise<void> {
    await this.redis.del(key(sessionId));
  }
}
