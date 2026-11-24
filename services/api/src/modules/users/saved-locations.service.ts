import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { SavedLocation } from '@tripmate/types';
import type { SavedLocationBody } from '@tripmate/validation';
import { CryptoService } from '../../infra/crypto/crypto.service.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { SavedLocation as Row } from '../../generated/prisma/client.js';

const MAX_SAVED = 10;
/** Labels a user can have at most one of. */
const SINGLE_LABELS = new Set(['HOME', 'OFFICE', 'COLLEGE']);
const notFound = () => new NotFoundException({ code: 'SAVED_LOCATION_NOT_FOUND', message: 'Saved place not found' });

/**
 * Saved places are private to their owner. The street address is encrypted at rest;
 * coordinates stay in plain columns because matching needs them, but are only ever returned
 * to the owner. Other users see the public `locality` at most.
 */
@Injectable()
export class SavedLocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  private view(r: Row): SavedLocation {
    return {
      id: r.id,
      label: r.label,
      customName: r.customName,
      address: r.addressCiphertext ? this.crypto.decrypt(r.addressCiphertext) : null,
      locality: r.locality,
      lat: r.lat,
      lng: r.lng,
    };
  }

  async list(userId: string): Promise<SavedLocation[]> {
    const rows = await this.prisma.savedLocation.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    return rows.map((r) => this.view(r));
  }

  async create(userId: string, body: SavedLocationBody): Promise<SavedLocation> {
    const count = await this.prisma.savedLocation.count({ where: { userId } });
    if (count >= MAX_SAVED) throw new ConflictException({ code: 'SAVED_LOCATION_LIMIT', message: `You can save up to ${MAX_SAVED} places` });
    await this.assertLabelFree(userId, body.label);
    const row = await this.prisma.savedLocation.create({
      data: {
        userId,
        label: body.label,
        customName: body.customName ?? null,
        addressCiphertext: body.address ? this.crypto.encrypt(body.address) : null,
        locality: body.locality,
        lat: body.lat,
        lng: body.lng,
      },
    });
    return this.view(row);
  }

  async update(userId: string, id: string, body: Partial<SavedLocationBody>): Promise<SavedLocation> {
    const existing = await this.prisma.savedLocation.findFirst({ where: { id, userId } });
    if (!existing) throw notFound();
    if (body.label && body.label !== existing.label) await this.assertLabelFree(userId, body.label);
    const { address, ...rest } = body;
    const row = await this.prisma.savedLocation.update({
      where: { id },
      data: {
        ...rest,
        ...(address !== undefined ? { addressCiphertext: address ? this.crypto.encrypt(address) : null } : {}),
      },
    });
    return this.view(row);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.savedLocation.deleteMany({ where: { id, userId } });
    if (!count) throw notFound();
  }

  private async assertLabelFree(userId: string, label: string): Promise<void> {
    if (!SINGLE_LABELS.has(label)) return;
    const taken = await this.prisma.savedLocation.count({ where: { userId, label: label as Row['label'] } });
    if (taken) throw new ConflictException({ code: 'SAVED_LOCATION_LABEL_TAKEN', message: `You already have a ${label.toLowerCase()} saved` });
  }
}
