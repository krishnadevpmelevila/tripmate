import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { ChatMessage } from '@tripmate/types';
import type { SendMessageBody } from '@tripmate/validation';
import type { Message, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { redactContactDetails } from './redact.js';

const toView = (m: Message): ChatMessage => ({ id: m.id, senderId: m.senderId, kind: m.kind, body: m.body, createdAt: m.createdAt.toISOString() });

/** Chat opens when a booking is accepted and closes a day after the trip. */
const OPEN_STATUSES = ['ACCEPTED', 'CONFIRMED', 'DRIVER_ARRIVED', 'IN_PROGRESS', 'COMPLETED'] as const;
const CLOSE_AFTER_MS = 24 * 3600_000;

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  /** Creates (or returns) the conversation for a booking between passenger and driver. */
  async openForBooking(tx: Prisma.TransactionClient, bookingId: string, passengerId: string, driverId: string, tripId: string): Promise<string> {
    const existing = await tx.conversation.findFirst({ where: { bookingId, kind: 'BOOKING' }, select: { id: true } });
    if (existing) return existing.id;
    const c = await tx.conversation.create({
      data: { kind: 'BOOKING', bookingId, tripId, participants: { create: [{ userId: passengerId }, { userId: driverId }] } },
    });
    return c.id;
  }

  private async assertParticipant(userId: string, conversationId: string) {
    const c = await this.prisma.conversation.findFirst({
      where: { id: conversationId, participants: { some: { userId, leftAt: null } } },
      include: { booking: { select: { status: true, completedAt: true } } },
    });
    if (!c) throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'Conversation not found' });
    return c;
  }

  async list(userId: string, conversationId: string, before?: string): Promise<ChatMessage[]> {
    await this.assertParticipant(userId, conversationId);
    const rows = await this.prisma.message.findMany({
      where: { conversationId, deletedAt: null, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    await this.prisma.conversationParticipant.update({ where: { conversationId_userId: { conversationId, userId } }, data: { lastReadAt: new Date() } });
    return rows.reverse().map(toView);
  }

  async send(userId: string, conversationId: string, body: SendMessageBody): Promise<ChatMessage> {
    const c = await this.assertParticipant(userId, conversationId);
    const b = c.booking;
    const open =
      b && (OPEN_STATUSES as readonly string[]).includes(b.status) && (!b.completedAt || Date.now() - b.completedAt.getTime() < CLOSE_AFTER_MS);
    if (!open) throw new ForbiddenException({ code: 'CONVERSATION_CLOSED', message: 'This conversation is closed' });

    const text = body.kind === 'TEXT' ? redactContactDetails(body.body) : { text: body.body, redacted: false };
    const message = await this.prisma.$transaction(async (tx) => {
      const m = await tx.message.create({
        data: { conversationId, senderId: userId, kind: body.kind, body: text.text, metadata: text.redacted ? { redacted: true } : {} },
      });
      await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: m.createdAt } });
      return m;
    });
    this.realtime.toRoom(`conversation:${conversationId}`, 'message.created', toView(message));
    return toView(message);
  }

  /** System notes in the thread (e.g. "Driver has arrived"). */
  async system(tx: Prisma.TransactionClient, bookingId: string, body: string): Promise<void> {
    const c = await tx.conversation.findFirst({ where: { bookingId }, select: { id: true } });
    if (c) await tx.message.create({ data: { conversationId: c.id, kind: 'SYSTEM', body } });
  }
}
