import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

export type RealtimeEvent =
  | 'booking.updated'
  | 'trip.updated'
  | 'trip.location'
  | 'message.created';

/**
 * Pushes events to connected clients. Rooms: `user:{id}`, `trip:{id}`, `conversation:{id}`.
 * Delivery is best effort; clients always re-fetch over REST, which is the source of truth.
 */
@Injectable()
export class RealtimeService {
  private server: Server | null = null;

  attach(server: Server): void {
    this.server = server;
  }

  toUser(userId: string, event: RealtimeEvent, payload: unknown): void {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  toRoom(room: `trip:${string}` | `conversation:${string}`, event: RealtimeEvent, payload: unknown): void {
    this.server?.to(room).emit(event, payload);
  }
}
