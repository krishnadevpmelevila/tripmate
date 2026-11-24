import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { buildLoggerParams } from './common/logging/logger.config.js';
import { AppConfig, AppConfigModule } from './config/app-config.js';
import { CryptoModule } from './infra/crypto/crypto.service.js';
import { MessagingModule } from './infra/messaging/messaging.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { RedisModule } from './infra/redis/redis.module.js';
import { StorageModule } from './infra/storage/storage.service.js';
import { MAINTENANCE_QUEUE, MaintenanceProcessor, MaintenanceScheduler } from './jobs/maintenance.processor.js';
import { AuditModule } from './modules/audit/audit.service.js';
import { UsersModule } from './modules/users/users.module.js';
import { VerificationModule } from './modules/verification/verification.module.js';

/** Background worker: BullMQ processors and schedules. Runs as a separate process (dist/worker.js). */
@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({ inject: [AppConfig], useFactory: buildLoggerParams }),
    PrismaModule,
    RedisModule,
    CryptoModule,
    StorageModule,
    MessagingModule,
    AuditModule,
    BullModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        connection: { url: config.get('REDIS_URL'), maxRetriesPerRequest: null },
        prefix: 'tripmate',
      }),
    }),
    BullModule.registerQueue({ name: MAINTENANCE_QUEUE }),
    UsersModule,
    VerificationModule,
  ],
  providers: [MaintenanceScheduler, MaintenanceProcessor],
})
export class WorkerModule {}
