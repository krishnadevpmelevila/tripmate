import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { DocumentSummary, UploadIntent } from '@tripmate/types';
import type { DocumentCompleteBody, DocumentUploadIntentBody } from '@tripmate/validation';
import type { Redis } from 'ioredis';
import type { RequestContext } from '../../common/auth/auth.types.js';
import { CryptoService } from '../../infra/crypto/crypto.service.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { REDIS } from '../../infra/redis/redis.module.js';
import { sniffMimeType } from '../../infra/storage/file-signature.js';
import { StorageService } from '../../infra/storage/storage.service.js';
import { AuditService } from '../audit/audit.service.js';
import { IDENTITY_TYPES, PERSON_LEVEL_TYPES, VEHICLE_LEVEL_TYPES, isIdentity, startOfDay } from './rules.js';
import { VerificationService, toDocumentSummary } from './verification.service.js';

const UPLOAD_TTL_SECONDS = 900;
const uploadKey = (id: string) => `upload:document:${id}`;

interface PendingUpload {
  userId: string;
  type: DocumentUploadIntentBody['type'];
  vehicleId: string | null;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  key: string;
}

/**
 * Identity and vehicle documents. Files go straight from the device to private storage through
 * a presigned URL bound to their exact type and checksum. On completion the server checks size,
 * checksum and real file type (magic bytes) before the document enters review.
 * Malware scanning is not yet integrated: documents stay scanStatus=PENDING.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly crypto: CryptoService,
    private readonly verification: VerificationService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async createUpload(userId: string, body: DocumentUploadIntentBody): Promise<UploadIntent> {
    const vehicleId = body.vehicleId ?? null;
    if (VEHICLE_LEVEL_TYPES.has(body.type) && !vehicleId) {
      throw new UnprocessableEntityException({ code: 'VEHICLE_REQUIRED', message: 'Choose the vehicle this document belongs to' });
    }
    if (PERSON_LEVEL_TYPES.has(body.type) && vehicleId) {
      throw new UnprocessableEntityException({ code: 'VEHICLE_NOT_ALLOWED', message: 'This document is about you, not a vehicle' });
    }
    if (vehicleId) {
      const owned = await this.prisma.vehicle.count({ where: { id: vehicleId, ownerId: userId, deletedAt: null } });
      if (!owned) throw new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });
    }
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { homeCity: { select: { documentRequirements: { select: { documentType: true } } } } },
    });
    if (!user.homeCity) {
      throw new UnprocessableEntityException({ code: 'HOME_CITY_REQUIRED', message: 'Choose your city before uploading documents' });
    }
    const required = new Set(user.homeCity.documentRequirements.map((r) => r.documentType));
    const accepted = isIdentity(body.type) ? [...required].some(isIdentity) : required.has(body.type) || body.type === 'OTHER';
    if (!accepted) {
      throw new UnprocessableEntityException({ code: 'DOCUMENT_NOT_REQUIRED', message: 'This document type is not used in your city' });
    }

    const uploadId = this.crypto.token(24);
    const pending: PendingUpload = {
      userId,
      type: body.type,
      vehicleId,
      mimeType: body.mimeType,
      sizeBytes: body.sizeBytes,
      sha256: body.sha256,
      key: `documents/${userId}/${randomUUID()}`,
    };
    const checksum = Buffer.from(body.sha256, 'hex').toString('base64');
    const uploadUrl = await this.storage.presignUpload(pending.key, body.mimeType, checksum, UPLOAD_TTL_SECONDS);
    await this.redis.set(uploadKey(uploadId), JSON.stringify(pending), 'EX', UPLOAD_TTL_SECONDS);
    return {
      uploadId,
      uploadUrl,
      headers: { 'Content-Type': body.mimeType, 'x-amz-checksum-sha256': checksum },
      expiresAt: new Date(Date.now() + UPLOAD_TTL_SECONDS * 1000).toISOString(),
    };
  }

  async complete(userId: string, body: DocumentCompleteBody, ctx: RequestContext): Promise<DocumentSummary> {
    const raw = await this.redis.get(uploadKey(body.uploadId));
    const pending = raw ? (JSON.parse(raw) as PendingUpload) : null;
    if (!pending || pending.userId !== userId) {
      throw new NotFoundException({ code: 'UPLOAD_NOT_FOUND', message: 'Upload expired or not found. Try again.' });
    }

    const requirement = await this.prisma.documentRequirement.findFirst({
      where: { city: { residents: { some: { id: userId } } }, documentType: isIdentity(pending.type) ? { in: IDENTITY_TYPES } : pending.type },
      select: { requiresExpiry: true },
    });
    const expiresAt = body.expiresAt ? new Date(`${body.expiresAt}T00:00:00Z`) : null;
    if (requirement?.requiresExpiry && !expiresAt) {
      throw new UnprocessableEntityException({ code: 'EXPIRY_REQUIRED', message: 'Enter the expiry date shown on the document' });
    }
    if (expiresAt && expiresAt < startOfDay(new Date())) {
      throw new UnprocessableEntityException({ code: 'DOCUMENT_EXPIRED', message: 'This document has already expired' });
    }

    const stored = await this.storage.stat(pending.key);
    if (!stored) throw new ConflictException({ code: 'UPLOAD_NOT_RECEIVED', message: 'We didn’t receive the file. Try uploading again.' });
    const checksum = Buffer.from(pending.sha256, 'hex').toString('base64');
    const head = await this.storage.readPrefix(pending.key, 16);
    if (stored.sizeBytes !== pending.sizeBytes || (stored.sha256Base64 && stored.sha256Base64 !== checksum) || sniffMimeType(head) !== pending.mimeType) {
      await this.storage.remove(pending.key);
      await this.redis.del(uploadKey(body.uploadId));
      throw new UnprocessableEntityException({ code: 'FILE_REJECTED', message: 'This file doesn’t look like a valid photo or PDF.' });
    }

    const doc = await this.prisma.$transaction(async (tx) => {
      await tx.document.updateMany({
        where: { userId, vehicleId: pending.vehicleId, supersededAt: null, type: isIdentity(pending.type) ? { in: IDENTITY_TYPES } : pending.type },
        data: { supersededAt: new Date() },
      });
      const created = await tx.document.create({
        data: {
          userId,
          vehicleId: pending.vehicleId,
          type: pending.type,
          storageKey: pending.key,
          mimeType: pending.mimeType,
          sizeBytes: pending.sizeBytes,
          sha256: pending.sha256,
          numberLast4: body.numberLast4?.toUpperCase() ?? null,
          expiresAt,
        },
      });
      await this.verification.recompute(userId, tx);
      await this.audit.record(
        { actorType: 'USER', actorUserId: userId, action: 'verification.document_uploaded', entityType: 'document', entityId: created.id, after: { type: created.type, vehicleId: created.vehicleId }, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
        tx,
      );
      return created;
    });
    await this.redis.del(uploadKey(body.uploadId));
    return toDocumentSummary(doc);
  }

  async list(userId: string): Promise<DocumentSummary[]> {
    const docs = await this.prisma.document.findMany({ where: { userId, supersededAt: null }, orderBy: { uploadedAt: 'desc' } });
    return docs.map(toDocumentSummary);
  }

  /** Short-lived download link for the owner's own document. */
  async downloadUrl(userId: string, documentId: string): Promise<{ url: string; expiresAt: string }> {
    const doc = await this.prisma.document.findFirst({ where: { id: documentId, userId } });
    if (!doc) throw new NotFoundException({ code: 'DOCUMENT_NOT_FOUND', message: 'Document not found' });
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[doc.mimeType] ?? 'bin';
    const url = await this.storage.presignDownload(doc.storageKey, 300, `${doc.type.toLowerCase()}.${ext}`);
    return { url, expiresAt: new Date(Date.now() + 300_000).toISOString() };
  }
}
