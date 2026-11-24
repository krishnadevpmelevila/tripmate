import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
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
      default:
        this.logger.warn({ job: job.name }, 'Unknown maintenance job');
        return { processed: 0 };
    }
  }
}
