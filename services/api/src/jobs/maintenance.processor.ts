import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { BookingsService } from '../modules/bookings/bookings.service.js';
import { RidesService } from '../modules/rides/rides.service.js';
import { TripsService } from '../modules/trips/trips.service.js';
import { AccountDeletionService } from '../modules/users/account-deletion.service.js';
import { VerificationService } from '../modules/verification/verification.service.js';

export const MAINTENANCE_QUEUE = 'maintenance';

/**
 * Daily housekeeping. Times are in IST because Kochi is the only live city; per-city
 * schedules arrive with multi-city operations.
 */
const SCHEDULES = [
  { id: 'documents.expire', pattern: '15 0 * * *' },
  { id: 'accounts.anonymise', pattern: '30 2 * * *' },
  { id: 'rides.materialise', pattern: '45 0 * * *' },
  { id: 'bookings.expire', pattern: '*/5 * * * *' },
  { id: 'locations.purge', pattern: '0 3 * * *' },
] as const;

@Injectable()
export class MaintenanceScheduler implements OnApplicationBootstrap {
  constructor(@InjectQueue(MAINTENANCE_QUEUE) private readonly queue: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    for (const s of SCHEDULES) {
      // Idempotent: re-running updates the existing scheduler instead of adding duplicates.
      await this.queue.upsertJobScheduler(s.id, { pattern: s.pattern, tz: 'Asia/Kolkata' }, { name: s.id, opts: { removeOnComplete: 100, removeOnFail: 500 } });
    }
  }
}

@Processor(MAINTENANCE_QUEUE)
export class MaintenanceProcessor extends WorkerHost {
  constructor(
    private readonly verification: VerificationService,
    private readonly deletion: AccountDeletionService,
    private readonly rides: RidesService,
    private readonly bookings: BookingsService,
    private readonly trips: TripsService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(MaintenanceProcessor.name);
  }

  async process(job: Job): Promise<{ processed: number }> {
    switch (job.name) {
      case 'documents.expire':
        return { processed: await this.verification.expireDue() };
      case 'accounts.anonymise':
        return { processed: await this.deletion.anonymiseDue() };
      case 'rides.materialise':
        return { processed: await this.rides.materialiseAll() };
      case 'bookings.expire':
        return { processed: await this.bookings.expireStale() };
      case 'locations.purge':
        return { processed: await this.trips.purgeLocations() };
      default:
        this.logger.warn({ job: job.name }, 'Unknown maintenance job');
        return { processed: 0 };
    }
  }
}
