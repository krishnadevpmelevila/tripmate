import { Inject, Injectable } from '@nestjs/common';
import type { HealthResponse, HealthStatus } from '@tripmate/types';
import type { Redis } from 'ioredis';
import { AppConfig } from '../../config/app-config.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { REDIS } from '../../infra/redis/redis.module.js';

type Check = HealthResponse['checks'][string];

const TIMEOUT_MS = 2_000;

async function timed(fn: () => Promise<string | void>): Promise<Check> {
  const started = performance.now();
  try {
    const message = await Promise.race([
      fn(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)),
    ]);
    return {
      status: 'ok',
      latencyMs: Math.round(performance.now() - started),
      ...(message ? { message } : {}),
    };
  } catch (err) {
    // Only a generic reason is exposed; details go to logs.
    return {
      status: 'down',
      message: err instanceof Error && err.message === 'timeout' ? 'timeout' : 'unreachable',
    };
  }
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly config: AppConfig,
  ) {}

  liveness(): { status: HealthStatus } {
    return { status: 'ok' };
  }

  async readiness(): Promise<HealthResponse> {
    const [database, redis] = await Promise.all([
      timed(async () => {
        const rows = await this.prisma.$queryRaw<
          { postgis: string }[]
        >`SELECT postgis_lib_version() AS postgis`;
        return `postgis ${rows[0]?.postgis ?? 'unknown'}`;
      }),
      timed(async () => {
        await this.redis.ping();
      }),
    ]);
    const checks = { database, redis };
    const status: HealthStatus = Object.values(checks).every((c) => c.status === 'ok')
      ? 'ok'
      : 'down';
    return {
      status,
      version: this.config.get('APP_VERSION'),
      uptimeSeconds: Math.round(process.uptime()),
      checks,
    };
  }
}
