import { describe, expect, it } from 'vitest';
import { daysOfWeek, latLng, normaliseIndianPhone, phoneE164, timeOfDay } from './index.js';

describe('phoneE164', () => {
  it.each(['+919876543210', '+916123456789', '+447911123456'])('accepts %s', (v) => {
    expect(phoneE164.safeParse(v).success).toBe(true);
  });

  it.each(['9876543210', '+91123456789', '+915876543210', '+91987654321012', 'abc'])(
    'rejects %s',
    (v) => {
      expect(phoneE164.safeParse(v).success).toBe(false);
    },
  );
});

describe('normaliseIndianPhone', () => {
  it.each([
    ['98765 43210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['+91 98765-43210', '+919876543210'],
  ])('%s → %s', (input, expected) => {
    expect(normaliseIndianPhone(input)).toBe(expected);
  });
});

describe('geo & time primitives', () => {
  it('validates coordinates', () => {
    expect(latLng.safeParse({ lat: 10.0159, lng: 76.3419 }).success).toBe(true);
    expect(latLng.safeParse({ lat: 91, lng: 76 }).success).toBe(false);
  });

  it('validates HH:mm', () => {
    expect(timeOfDay.safeParse('08:00').success).toBe(true);
    expect(timeOfDay.safeParse('18:30').success).toBe(true);
    expect(timeOfDay.safeParse('24:00').success).toBe(false);
    expect(timeOfDay.safeParse('8:00').success).toBe(false);
  });

  it('rejects duplicate days', () => {
    expect(daysOfWeek.safeParse(['MON', 'TUE']).success).toBe(true);
    expect(daysOfWeek.safeParse(['MON', 'MON']).success).toBe(false);
    expect(daysOfWeek.safeParse([]).success).toBe(false);
  });
});
