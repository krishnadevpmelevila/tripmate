import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { SessionService } from '../sessions/session.service.js';
import { TokenService } from '../sessions/token.service.js';
import { RealtimeService } from './realtime.service.js';

const ROOM = /^(trip|conversation):([0-9a-f-]{36})$/;

/** Booking states in which a passenger may follow the trip live. */
const LIVE_STATUSES = ['ACCEPTED', 'CONFIRMED', 'DRIVER_ARRIVED', 'IN_PROGRESS'] as const;

/**
 * Authenticated Socket.IO endpoint at /rt. Clients connect with `auth: { token: <accessToken> }`,
 * are placed in their own user room, and may subscribe only to trips and conversations they take
 * part in.
 */
@WebSocketGateway({ namespace: '/rt' })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  afterInit(server: Server): void {
    // Namespaced gateways receive the namespace; emit through it.
    this.realtime.attach(server);
  }

  async handleConnection(socket: Socket): Promise<void> {
    try {
      const token = (socket.handshake.auth as { token?: unknown })?.token;
      if (typeof token !== 'string') throw new Error('missing token');
      const claims = await this.tokens.verify(token);
      if (!(await this.sessions.isActive(claims.sessionId))) throw new Error('revoked');
      socket.data.userId = claims.userId;
      await socket.join(`user:${claims.userId}`);
    } catch {
      socket.emit('error', { code: 'UNAUTHENTICATED' });
      socket.disconnect(true);
    }
  }

  @SubscribeMessage('subscribe')
  async subscribe(@ConnectedSocket() socket: Socket, @MessageBody() body: { room?: unknown }): Promise<{ ok: boolean }> {
    const userId = socket.data.userId as string | undefined;
    const m = typeof body?.room === 'string' ? ROOM.exec(body.room) : null;
    if (!userId || !m) return { ok: false };
    const [, kind, id] = m;
    const allowed = kind === 'trip' ? await this.canFollowTrip(userId, id!) : await this.inConversation(userId, id!);
    if (!allowed) {
      this.logger.warn(`Refused ${kind} subscription for user ${userId}`);
      return { ok: false };
    }
    await socket.join(`${kind}:${id}`);
    return { ok: true };
  }

  @SubscribeMessage('unsubscribe')
  async unsubscribe(@ConnectedSocket() socket: Socket, @MessageBody() body: { room?: unknown }): Promise<{ ok: boolean }> {
    if (typeof body?.room === 'string' && ROOM.test(body.room)) await socket.leave(body.room);
    return { ok: true };
  }

  private async canFollowTrip(userId: string, tripId: string): Promise<boolean> {
    const n = await this.prisma.trip.count({
      where: {
        id: tripId,
        OR: [{ driverId: userId }, { bookings: { some: { passengerId: userId, status: { in: [...LIVE_STATUSES] } } } }],
      },
    });
    return n > 0;
  }

  private async inConversation(userId: string, conversationId: string): Promise<boolean> {
    return (await this.prisma.conversationParticipant.count({ where: { conversationId, userId, leftAt: null } })) > 0;
  }
}
