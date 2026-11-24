import { ConflictException } from '@nestjs/common';
import { canTransition, seatEffect, type BookingActor } from '@tripmate/shared';
import type { BookingStatus, BookingCancellationReason } from '@tripmate/types';
import type { Prisma } from '../../generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

export interface TransitionInput {
  bookingId: string;
  to: BookingStatus;
  actor: BookingActor;
  actorUserId?: string | null;
  actorAdminId?: string | null;
  cancellation?: { reason: BookingCancellationReason; note?: string | null };
  metadata?: Prisma.InputJsonValue;
}

export class SeatsUnavailableError extends ConflictException {
  constructor() {
    super({ code: 'NO_SEATS_LEFT', message: 'Sorry, those seats were just taken' });
  }
}

const TIMESTAMP_FIELD: Partial<Record<BookingStatus, 'requestedAt' | 'acceptedAt' | 'confirmedAt' | 'completedAt' | 'cancelledAt'>> = {
  REQUESTED: 'requestedAt',
  ACCEPTED: 'acceptedAt',
  CONFIRMED: 'confirmedAt',
  COMPLETED: 'completedAt',
  CANCELLED: 'cancelledAt',
  EXPIRED: 'cancelledAt',
};

/**
 * The only way a booking changes state. In one transaction it:
 *  1. checks the move is legal for this actor (shared state machine),
 *  2. updates the booking only if it is still in the state we read (optimistic version check),
 *  3. reserves or releases seats with a conditional update that can never exceed capacity,
 *  4. appends a booking_events row.
 * Any failure rolls the whole thing back.
 */
export async function transitionBooking(tx: Tx, input: TransitionInput): Promise<{ from: BookingStatus; tripId: string; seats: number }> {
  const b = await tx.booking.findUniqueOrThrow({ where: { id: input.bookingId }, select: { status: true, version: true, tripId: true, seats: true } });
  if (!canTransition(b.status, input.to, input.actor)) {
    throw new ConflictException({ code: 'INVALID_BOOKING_STATE', message: `This booking can’t be ${input.to.toLowerCase().replace('_', ' ')} now`, details: { status: b.status } });
  }
  const stamp = TIMESTAMP_FIELD[input.to];
  const updated = await tx.booking.updateMany({
    where: { id: input.bookingId, status: b.status, version: b.version },
    data: {
      status: input.to,
      version: { increment: 1 },
      ...(stamp ? { [stamp]: new Date() } : {}),
      ...(input.to === 'CANCELLED' && input.cancellation
        ? { cancelledBy: input.actor, cancellationReason: input.cancellation.reason, cancellationNote: input.cancellation.note ?? null }
        : {}),
    },
  });
  if (updated.count !== 1) {
    throw new ConflictException({ code: 'BOOKING_CHANGED', message: 'This booking was just updated. Refresh and try again.' });
  }

  const effect = seatEffect(b.status, input.to);
  if (effect === 'RESERVE') {
    const reserved = await tx.$executeRaw`
      UPDATE trips SET seats_booked = seats_booked + ${b.seats}, updated_at = now()
      WHERE id = ${b.tripId}::uuid AND status IN ('SCHEDULED', 'IN_PROGRESS') AND seats_booked + ${b.seats} <= seats_total`;
    if (reserved !== 1) throw new SeatsUnavailableError();
  } else if (effect === 'RELEASE') {
    await tx.$executeRaw`
      UPDATE trips SET seats_booked = GREATEST(seats_booked - ${b.seats}, 0), updated_at = now()
      WHERE id = ${b.tripId}::uuid`;
  }

  await tx.bookingEvent.create({
    data: {
      bookingId: input.bookingId,
      fromStatus: b.status,
      toStatus: input.to,
      actorType: input.actor,
      actorUserId: input.actorUserId ?? null,
      actorAdminId: input.actorAdminId ?? null,
      reason: input.cancellation?.reason ?? null,
      metadata: input.metadata ?? {},
    },
  });
  return { from: b.status, tripId: b.tripId, seats: b.seats };
}
