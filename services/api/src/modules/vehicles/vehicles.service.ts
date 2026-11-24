import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { Vehicle } from '@tripmate/types';
import type { CreateVehicleBody } from '@tripmate/validation';
import type { RequestContext } from '../../common/auth/auth.types.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { VerificationService, toVehicleView } from '../verification/verification.service.js';

const MAX_VEHICLES = 5;
const notFound = () => new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; meta?: { driverAdapterError?: { cause?: { originalCode?: string } } } };
  return e?.code === 'P2002' || e?.code === '23505' || e?.meta?.driverAdapterError?.cause?.originalCode === '23505';
}

@Injectable()
export class VehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string): Promise<Vehicle[]> {
    const rows = await this.prisma.vehicle.findMany({ where: { ownerId: userId, deletedAt: null }, orderBy: { createdAt: 'asc' } });
    return rows.map(toVehicleView);
  }

  async get(userId: string, id: string): Promise<Vehicle> {
    const v = await this.prisma.vehicle.findFirst({ where: { id, ownerId: userId, deletedAt: null } });
    if (!v) throw notFound();
    return toVehicleView(v);
  }

  async create(userId: string, body: CreateVehicleBody, ctx: RequestContext): Promise<Vehicle> {
    const count = await this.prisma.vehicle.count({ where: { ownerId: userId, deletedAt: null } });
    if (count >= MAX_VEHICLES) throw new ConflictException({ code: 'VEHICLE_LIMIT', message: `You can add up to ${MAX_VEHICLES} vehicles` });
    await this.assertSeatsAllowed(userId, body.type, body.seatCapacity);
    try {
      const v = await this.prisma.$transaction(async (tx) => {
        const created = await tx.vehicle.create({
          data: {
            ownerId: userId,
            type: body.type,
            make: body.make,
            model: body.model,
            colour: body.colour,
            registrationNumber: body.registrationNumber,
            year: body.year ?? null,
            fuelType: body.fuelType ?? null,
            seatCapacity: body.seatCapacity,
          },
        });
        await this.verification.recompute(userId, tx);
        await this.audit.record(
          { actorType: 'USER', actorUserId: userId, action: 'vehicle.created', entityType: 'vehicle', entityId: created.id, after: { type: created.type }, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
          tx,
        );
        return tx.vehicle.findUniqueOrThrow({ where: { id: created.id } });
      });
      return toVehicleView(v);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException({
          code: 'VEHICLE_ALREADY_REGISTERED',
          message: 'This vehicle is already registered on TripMate. Contact support if it’s yours.',
        });
      }
      throw err;
    }
  }

  async update(userId: string, id: string, body: Partial<Omit<CreateVehicleBody, 'type' | 'registrationNumber'>>): Promise<Vehicle> {
    const existing = await this.prisma.vehicle.findFirst({ where: { id, ownerId: userId, deletedAt: null } });
    if (!existing) throw notFound();
    if (body.seatCapacity !== undefined) {
      if (existing.type === 'BIKE' && body.seatCapacity !== 1) {
        throw new UnprocessableEntityException({ code: 'SEATS_EXCEED_POLICY', message: 'A bike can carry one passenger' });
      }
      await this.assertSeatsAllowed(userId, existing.type, body.seatCapacity);
    }
    const v = await this.prisma.vehicle.update({ where: { id }, data: body });
    return toVehicleView(v);
  }

  /** Removes a vehicle from the account. Kept in the database for trip history. */
  async remove(userId: string, id: string, ctx: RequestContext): Promise<void> {
    const existing = await this.prisma.vehicle.findFirst({ where: { id, ownerId: userId, deletedAt: null } });
    if (!existing) throw notFound();
    const activeOffers = await this.prisma.rideOffer.count({ where: { vehicleId: id, status: 'ACTIVE' } });
    if (activeOffers) {
      throw new ConflictException({ code: 'VEHICLE_IN_USE', message: 'End the rides that use this vehicle before removing it' });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.vehicle.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
      await this.verification.recompute(userId, tx);
      await this.audit.record(
        { actorType: 'USER', actorUserId: userId, action: 'vehicle.removed', entityType: 'vehicle', entityId: id, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
        tx,
      );
    });
  }

  private async assertSeatsAllowed(userId: string, type: 'CAR' | 'BIKE', seats: number): Promise<void> {
    const policy = await this.prisma.cityPolicy.findFirst({
      where: { city: { residents: { some: { id: userId } } } },
      select: { maxSeatsCar: true, maxSeatsBike: true },
    });
    if (!policy) return;
    const max = type === 'CAR' ? policy.maxSeatsCar : policy.maxSeatsBike;
    if (seats > max) {
      throw new UnprocessableEntityException({ code: 'SEATS_EXCEED_POLICY', message: `You can offer up to ${max} seat${max === 1 ? '' : 's'} in your city` });
    }
  }
}
