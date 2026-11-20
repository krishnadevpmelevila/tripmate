import { Global, Inject, Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';

export const REDIS = Symbol('REDIS');

/** Creates the shared Redis connection. Fails fast instead of queueing when Redis is down. */
function createRedis(config: AppConfig, logger: PinoLogger): Redis {
  const client = new Redis(config.get('REDIS_URL'), {
    lazyConnect: false,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 2_000,
    retryStrategy: (times) => Math.min(times * 500, 10_000),
  });
  let lastError = '';
  client.on('error', (err: Error) => {
    // ioredis retries forever; log each distinct failure once instead of every retry.
    if (err.message !== lastError) logger.warn({ err: err.message }, 'Redis connection error');
    lastError = err.message;
  });
  client.on('ready', () => {
    lastError = '';
    logger.info('Redis connected');
  });
  return client;
}

@Injectable()
class RedisLifecycle implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  async onModuleDestroy(): Promise<void> {
    this.redis.disconnect();
  }
}

@Global()
@Module({
  providers: [
    { provide: REDIS, inject: [AppConfig, PinoLogger], useFactory: createRedis },
    RedisLifecycle,
  ],
  exports: [REDIS],
})
export class RedisModule {}
