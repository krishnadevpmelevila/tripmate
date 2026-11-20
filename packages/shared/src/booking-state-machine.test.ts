import { describe, expect, it } from 'vitest';
import { BookingStatus } from '@tripmate/types';
import {
  BOOKING_TRANSITIONS,
  IllegalBookingTransitionError,
  allowedTransitions,
  assertTransition,
  canTransition,
  holdsSeat,
  seatEffect,
} from './index.js';

const ALL = Object.values(BookingStatus);

describe('booking state machine', () => {
  it('defines every status', () => {
    expect(Object.keys(BOOKING_TRANSITIONS).sort()).toEqual([...ALL].sort());
  });

  it('follows the happy path', () => {
    const path = [
      ['DRAFT', 'REQUESTED', 'PASSENGER'],
      ['REQUESTED', 'ACCEPTED', 'DRIVER'],
      ['ACCEPTED', 'CONFIRMED', 'PASSENGER'],
      ['CONFIRMED', 'DRIVER_ARRIVED', 'DRIVER'],
      ['DRIVER_ARRIVED', 'IN_PROGRESS', 'DRIVER'],
      ['IN_PROGRESS', 'COMPLETED', 'DRIVER'],
    ] as const;
    for (const [from, to, actor] of path) expect(canTransition(from, to, actor)).toBe(true);
  });

  it('treats CANCELLED and EXPIRED as terminal', () => {
    expect(allowedTransitions('CANCELLED')).toEqual([]);
    expect(allowedTransitions('EXPIRED')).toEqual([]);
  });

  it('enforces actor permissions', () => {
    expect(canTransition('REQUESTED', 'ACCEPTED', 'PASSENGER')).toBe(false);
    expect(canTransition('CONFIRMED', 'IN_PROGRESS', 'PASSENGER')).toBe(false);
    expect(canTransition('REQUESTED', 'EXPIRED', 'DRIVER')).toBe(false);
    expect(canTransition('DISPUTED', 'COMPLETED', 'DRIVER')).toBe(false);
    expect(canTransition('DISPUTED', 'COMPLETED', 'ADMIN')).toBe(true);
  });

  it('rejects skipping acceptance', () => {
    expect(canTransition('REQUESTED', 'CONFIRMED', 'PASSENGER')).toBe(false);
    expect(canTransition('REQUESTED', 'CONFIRMED', 'SYSTEM')).toBe(false);
    expect(() => assertTransition('REQUESTED', 'COMPLETED', 'SYSTEM')).toThrow(
      IllegalBookingTransitionError,
    );
  });

  it('never allows leaving a terminal state', () => {
    for (const to of ALL) {
      for (const actor of ['PASSENGER', 'DRIVER', 'SYSTEM', 'ADMIN'] as const) {
        expect(canTransition('CANCELLED', to, actor)).toBe(false);
        expect(canTransition('EXPIRED', to, actor)).toBe(false);
      }
    }
  });
});

describe('seat accounting', () => {
  it('reserves on acceptance and releases on cancel/expiry', () => {
    expect(seatEffect('REQUESTED', 'ACCEPTED')).toBe('RESERVE');
    expect(seatEffect('ACCEPTED', 'CANCELLED')).toBe('RELEASE');
    expect(seatEffect('ACCEPTED', 'EXPIRED')).toBe('RELEASE');
    expect(seatEffect('CONFIRMED', 'CANCELLED')).toBe('RELEASE');
    expect(seatEffect('DRIVER_ARRIVED', 'CANCELLED')).toBe('RELEASE');
  });

  it('does not touch seats for non-holding transitions', () => {
    expect(seatEffect('DRAFT', 'REQUESTED')).toBe('NONE');
    expect(seatEffect('REQUESTED', 'CANCELLED')).toBe('NONE');
    expect(seatEffect('REQUESTED', 'EXPIRED')).toBe('NONE');
    expect(seatEffect('ACCEPTED', 'CONFIRMED')).toBe('NONE');
    expect(seatEffect('IN_PROGRESS', 'COMPLETED')).toBe('NONE');
    expect(seatEffect('IN_PROGRESS', 'DISPUTED')).toBe('NONE');
    expect(seatEffect('DISPUTED', 'CANCELLED')).toBe('NONE');
  });

  it('keeps the seat counter consistent along every legal path', () => {
    // Walk every legal path from DRAFT. A single booking holds at most one unit,
    // always holds it in seat-holding states, and never before acceptance.
    const walk = (status: BookingStatus, held: number, depth: number): void => {
      expect(held).toBeGreaterThanOrEqual(0);
      expect(held).toBeLessThanOrEqual(1);
      if (holdsSeat(status)) expect(held).toBe(1);
      if (status === 'DRAFT' || status === 'REQUESTED') expect(held).toBe(0);
      if (depth > 12) return;
      for (const to of allowedTransitions(status)) {
        const effect = seatEffect(status, to);
        walk(to, held + (effect === 'RESERVE' ? 1 : effect === 'RELEASE' ? -1 : 0), depth + 1);
      }
    };
    walk('DRAFT', 0, 0);
  });
});
