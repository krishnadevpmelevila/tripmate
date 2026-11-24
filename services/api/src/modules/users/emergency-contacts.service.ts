import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { EmergencyContact } from '@tripmate/types';
import type { EmergencyContactBody } from '@tripmate/validation';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

const MAX_CONTACTS = 3;
const notFound = () => new NotFoundException({ code: 'EMERGENCY_CONTACT_NOT_FOUND', message: 'Contact not found' });
const select = { id: true, name: true, phone: true, relationship: true, notifyOnSos: true } as const;

@Injectable()
export class EmergencyContactsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string): Promise<EmergencyContact[]> {
    return this.prisma.emergencyContact.findMany({ where: { userId }, select, orderBy: { createdAt: 'asc' } });
  }

  async create(userId: string, body: EmergencyContactBody): Promise<EmergencyContact> {
    await this.assertNotSelf(userId, body.phone);
    const contacts = await this.prisma.emergencyContact.findMany({ where: { userId }, select: { phone: true } });
    if (contacts.length >= MAX_CONTACTS) {
      throw new ConflictException({ code: 'EMERGENCY_CONTACT_LIMIT', message: `You can add up to ${MAX_CONTACTS} emergency contacts` });
    }
    if (contacts.some((c) => c.phone === body.phone)) {
      throw new ConflictException({ code: 'EMERGENCY_CONTACT_EXISTS', message: 'This number is already an emergency contact' });
    }
    return this.prisma.emergencyContact.create({ data: { userId, ...body, relationship: body.relationship ?? null }, select });
  }

  async update(userId: string, id: string, body: Partial<EmergencyContactBody>): Promise<EmergencyContact> {
    if (body.phone) await this.assertNotSelf(userId, body.phone);
    const { count } = await this.prisma.emergencyContact.updateMany({ where: { id, userId }, data: body });
    if (!count) throw notFound();
    return this.prisma.emergencyContact.findUniqueOrThrow({ where: { id }, select });
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.emergencyContact.deleteMany({ where: { id, userId } });
    if (!count) throw notFound();
  }

  private async assertNotSelf(userId: string, phone: string): Promise<void> {
    const me = await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
    if (me?.phone === phone) {
      throw new UnprocessableEntityException({ code: 'EMERGENCY_CONTACT_SELF', message: "Your emergency contact can't be your own number" });
    }
  }
}
