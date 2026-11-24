import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { DocumentSummary, DocumentType, RequirementStatus, VerificationOverview, VerificationStatus } from '@tripmate/types';
import type { Document, Prisma, Vehicle } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  IDENTITY_TYPES,
  combine,
  driverRequirementTypes,
  isIdentity,
  nextStep,
  requirementStatus,
  startOfDay,
  vehicleRequirementTypes,
  withSuspension,
} from './rules.js';

type Db = Prisma.TransactionClient | PrismaService;

export function toDocumentSummary(d: Document): DocumentSummary {
  return {
    id: d.id,
    type: d.type,
    vehicleId: d.vehicleId,
    status: d.status,
    scanStatus: d.scanStatus,
    expiresAt: d.expiresAt ? d.expiresAt.toISOString().slice(0, 10) : null,
    numberLast4: d.numberLast4,
    rejectionReason: d.rejectionReason,
    uploadedAt: d.uploadedAt.toISOString(),
  };
}

export function toVehicleView(v: Vehicle) {
  return {
    id: v.id,
    type: v.type,
    make: v.make,
    model: v.model,
    colour: v.colour,
    registrationNumber: v.registrationNumber,
    year: v.year,
    fuelType: v.fuelType,
    seatCapacity: v.seatCapacity,
    verificationStatus: v.verificationStatus,
    createdAt: v.createdAt.toISOString(),
  };
}

/**
 * Derives identity, driver and vehicle verification from the latest documents and the city's
 * requirements. Only APPROVED drivers with an APPROVED vehicle may offer rides.
 */
@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async load(db: Db, userId: string) {
    const user = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        status: true,
        homeCity: { select: { id: true, slug: true, name: true, documentRequirements: true } },
        driverVerification: { select: { status: true } },
        profile: { select: { identityStatus: true } },
      },
    });
    const vehicles = await db.vehicle.findMany({ where: { ownerId: userId, deletedAt: null }, orderBy: { createdAt: 'asc' } });
    const docs = await db.document.findMany({ where: { userId, supersededAt: null }, orderBy: { uploadedAt: 'desc' } });
    return { user, vehicles, docs, reqs: user.homeCity?.documentRequirements ?? [] };
  }

  private latest(docs: Document[], types: DocumentType[], vehicleId: string | null): Document | null {
    return docs.find((d) => types.includes(d.type) && d.vehicleId === vehicleId) ?? null;
  }

  async overview(userId: string): Promise<VerificationOverview> {
    const { user, vehicles, docs, reqs } = await this.load(this.prisma, userId);
    const today = new Date();
    const describe = (type: DocumentType, vehicleId: string | null): RequirementStatus => {
      const accepted = isIdentity(type) ? IDENTITY_TYPES : [type];
      const req = reqs.find((r) => (isIdentity(type) ? isIdentity(r.documentType) && r.vehicleType === null : r.documentType === type));
      const doc = this.latest(docs, accepted, vehicleId);
      return {
        documentType: type,
        acceptedTypes: accepted,
        description: req?.description ?? null,
        requiresExpiry: req?.requiresExpiry ?? false,
        isRequired: req?.isRequired ?? true,
        status: requirementStatus(doc, today),
        document: doc ? toDocumentSummary(doc) : null,
      };
    };

    const vehicleTypes = [...new Set(vehicles.map((v) => v.type))];
    const driverTypes = driverRequirementTypes(reqs, vehicleTypes);
    const identity = describe('IDENTITY_AADHAAR', null);
    const driverStatus = withSuspension(
      user.driverVerification?.status,
      combine(driverTypes.map((t) => describe(t, null).status)),
    );
    const vehicleViews = vehicles.map((v) => {
      const requirements = vehicleRequirementTypes(reqs, v.type).map((t) => describe(t, v.id));
      // The licence is a person-level document but is shown with each vehicle for clarity.
      if (driverTypes.includes('DRIVING_LICENCE')) requirements.unshift(describe('DRIVING_LICENCE', null));
      return { vehicle: toVehicleView(v), status: v.verificationStatus, requirements };
    });

    const canOfferRides = user.status === 'ACTIVE' && driverStatus === 'APPROVED' && vehicles.some((v) => v.verificationStatus === 'APPROVED');
    const driverRequirementStatuses = driverTypes.map((t) => describe(t, null).status);
    return {
      city: user.homeCity ? { slug: user.homeCity.slug, name: user.homeCity.name } : null,
      driverStatus,
      identity,
      vehicles: vehicleViews,
      canOfferRides,
      nextStep: nextStep({
        hasCity: !!user.homeCity,
        canOfferRides,
        vehicleCount: vehicles.length,
        statuses: [
          ...(driverStatus === 'SUSPENDED' ? ['SUSPENDED' as const] : []),
          ...driverRequirementStatuses,
          ...vehicleViews.flatMap((v) => (v.status === 'SUSPENDED' ? ['SUSPENDED' as const] : v.requirements.map((r) => r.status))),
        ],
      }),
    };
  }

  /** Recomputes and stores identity, driver and per-vehicle status. Call after any document change. */
  async recompute(userId: string, db: Db = this.prisma): Promise<void> {
    const { user, vehicles, docs, reqs } = await this.load(db, userId);
    if (!user.homeCity) return;
    const today = new Date();
    const status = (types: DocumentType[], vehicleId: string | null) => requirementStatus(this.latest(docs, types, vehicleId), today);

    const identity = status(IDENTITY_TYPES, null);
    await db.profile.updateMany({ where: { userId }, data: { identityStatus: identity === 'MISSING' ? null : identity } });

    const driverTypes = driverRequirementTypes(reqs, [...new Set(vehicles.map((v) => v.type))]);
    const driver = withSuspension(
      user.driverVerification?.status,
      combine(driverTypes.map((t) => status(isIdentity(t) ? IDENTITY_TYPES : [t], null))),
    );
    await db.driverVerification.upsert({
      where: { userId },
      create: { userId, status: driver, approvedAt: driver === 'APPROVED' ? new Date() : null },
      update: { status: driver, ...(driver === 'APPROVED' && user.driverVerification?.status !== 'APPROVED' ? { approvedAt: new Date() } : {}) },
    });

    for (const v of vehicles) {
      const computed = withSuspension(v.verificationStatus, combine(vehicleRequirementTypes(reqs, v.type).map((t) => status([t], v.id))));
      if (computed !== v.verificationStatus) await db.vehicle.update({ where: { id: v.id }, data: { verificationStatus: computed } });
    }
  }

  /**
   * Records a reviewer's decision on a document. Used by the admin verification queue (Phase 5).
   */
  async review(documentId: string, decision: 'APPROVED' | 'REJECTED', adminId: string, reason?: string): Promise<DocumentSummary> {
    if (decision === 'REJECTED' && !reason) {
      throw new UnprocessableEntityException({ code: 'REASON_REQUIRED', message: 'A reason is required to reject a document' });
    }
    return this.prisma.$transaction(async (tx) => {
      const doc = await tx.document.findUnique({ where: { id: documentId } });
      if (!doc || doc.supersededAt) throw new NotFoundException({ code: 'DOCUMENT_NOT_FOUND', message: 'Document not found' });
      const updated = await tx.document.update({
        where: { id: documentId },
        data: { status: decision, reviewedById: adminId, reviewedAt: new Date(), rejectionReason: decision === 'REJECTED' ? reason! : null },
      });
      await this.recompute(doc.userId, tx);
      await this.audit.record(
        { actorType: 'ADMIN', actorAdminId: adminId, action: `verification.document.${decision.toLowerCase()}`, entityType: 'document', entityId: documentId, before: { status: doc.status }, after: { status: decision, reason: reason ?? null } },
        tx,
      );
      return toDocumentSummary(updated);
    });
  }

  /** Marks approved documents past their expiry date as EXPIRED and updates affected users. */
  async expireDue(now = new Date()): Promise<number> {
    const due = await this.prisma.document.findMany({
      where: { status: 'APPROVED', supersededAt: null, expiresAt: { lt: startOfDay(now) } },
      select: { id: true, userId: true },
      take: 1000,
    });
    if (!due.length) return 0;
    await this.prisma.document.updateMany({ where: { id: { in: due.map((d) => d.id) } }, data: { status: 'EXPIRED' } });
    for (const userId of new Set(due.map((d) => d.userId))) {
      await this.prisma.$transaction((tx) => this.recompute(userId, tx));
    }
    await this.audit.record({ actorType: 'SYSTEM', action: 'verification.documents_expired', entityType: 'document', after: { count: due.length } });
    return due.length;
  }

  /** The VerificationStatus a vehicle or driver must have to publish rides. */
  static readonly PUBLISHABLE: VerificationStatus = 'APPROVED';
}
