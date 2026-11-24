import { Global, Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

export interface AuditEntry {
  actorType: 'USER' | 'ADMIN' | 'SYSTEM';
  actorUserId?: string | null;
  actorAdminId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  cityId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

type Tx = Pick<PrismaService, 'auditLog'>;

/** Append-only audit trail. Pass the transaction client so the entry commits with the change. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, tx: Tx = this.prisma): Promise<void> {
    const { ip, userAgent, ...rest } = entry;
    const data: Prisma.AuditLogUncheckedCreateInput = {
      ...rest,
      ipAddress: ip ?? null,
      userAgent: userAgent?.slice(0, 512) ?? null,
    };
    await tx.auditLog.create({ data });
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
