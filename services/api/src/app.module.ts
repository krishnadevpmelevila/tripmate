import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { HttpThrottlerGuard } from './common/throttle/http-throttler.guard.js';
import type { Redis } from 'ioredis';
import { LoggerModule } from 'nestjs-pino';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { buildLoggerParams } from './common/logging/logger.config.js';
import { RedisThrottlerStorage } from './common/throttle/redis-throttler.storage.js';
import { AppConfig, AppConfigModule } from './config/app-config.js';
import { CryptoModule } from './infra/crypto/crypto.service.js';
import { MessagingModule } from './infra/messaging/messaging.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { REDIS, RedisModule } from './infra/redis/redis.module.js';
import { StorageModule } from './infra/storage/storage.service.js';
import { AuditModule } from './modules/audit/audit.service.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CitiesModule } from './modules/cities/cities.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { VehiclesModule } from './modules/vehicles/vehicles.module.js';
import { VerificationModule } from './modules/verification/verification.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { GeoModule } from './modules/geo/geo.module.js';
import { MatchingModule } from './modules/matching/matching.module.js';
import { RealtimeModule } from './modules/realtime/realtime.module.js';
import { RidesModule } from './modules/rides/rides.module.js';
import { TripsModule } from './modules/trips/trips.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({ inject: [AppConfig], useFactory: buildLoggerParams }),
    PrismaModule,
    RedisModule,
    // Counters live in Redis so limits hold across instances. Auth routes add stricter limits.
    ThrottlerModule.forRootAsync({
      inject: [REDIS],
      useFactory: (redis: Redis) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
    CryptoModule,
    StorageModule,
    MessagingModule,
    AuditModule,
    SessionsModule,
    HealthModule,
    CitiesModule,
    AuthModule,
    UsersModule,
    VerificationModule,
    VehiclesModule,
    RealtimeModule,
    GeoModule,
    RidesModule,
    MatchingModule,
    ChatModule,
    BookingsModule,
    TripsModule,
  ],
  providers: [
    // Order matters: rate limiting runs before authentication.
    { provide: APP_GUARD, useClass: HttpThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
