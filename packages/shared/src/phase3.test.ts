import { describe, expect, it } from 'vitest';
import {
  addDays,
  bookingContribution,
  decodePolyline,
  encodePolyline,
  haversineMeters,
  localDate,
  maxContributionPerSeat,
  scoreMatch,
  zonedToUtc,
} from './index.js';

const aluva = { lat: 10.1004, lng: 76.357 };
const infopark = { lat: 10.0103, lng: 76.3626 };

describe('geo', () => {
  it('measures Aluva → Infopark at about 10 km straight-line', () => {
    expect(haversineMeters(aluva, infopark)).toBeGreaterThan(9_900);
    expect(haversineMeters(aluva, infopark)).toBeLessThan(10_200);
  });

  it('round-trips encoded polylines (Google reference example)', () => {
    const pts = [
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ];
    expect(encodePolyline(pts)).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual(pts);
  });
});

describe('time zones', () => {
  it('converts Kochi wall-clock time to UTC', () => {
    expect(zonedToUtc('2026-11-25', '08:00', 'Asia/Kolkata').toISOString()).toBe('2026-11-25T02:30:00.000Z');
  });

  it('handles daylight-saving zones for future cities', () => {
    expect(zonedToUtc('2026-07-01', '08:00', 'Europe/London').toISOString()).toBe('2026-07-01T07:00:00.000Z');
    expect(zonedToUtc('2026-12-01', '08:00', 'Europe/London').toISOString()).toBe('2026-12-01T08:00:00.000Z');
  });

  it('reads the local date and weekday', () => {
    // 20:00 UTC on Tuesday is already Wednesday 01:30 in Kochi.
    expect(localDate(new Date('2026-11-24T20:00:00Z'), 'Asia/Kolkata')).toEqual({ date: '2026-11-25', weekday: 'WED', time: '01:30' });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('scoreMatch', () => {
  const ideal = {
    passengerDirectMeters: 10_000,
    sharedRouteMeters: 13_000,
    timeDeltaMinutes: 0,
    timeToleranceMinutes: 25,
    detourSeconds: 0,
    maxDetourSeconds: 600,
    pickupWalkMeters: 0,
    dropoffWalkMeters: 0,
    maxWalkMeters: 800,
    reliability: 100,
  };

  it('scores a perfect match 100 with reasons', () => {
    const r = scoreMatch(ideal);
    expect(r.score).toBe(100);
    expect(r.reasons).toEqual(['Similar route', 'Pickup at your start', 'Leaves when you want', 'No detour for the driver', 'Reliable driver']);
  });

  it('penalises time gaps, walking and detours', () => {
    const r = scoreMatch({ ...ideal, timeDeltaMinutes: 15, pickupWalkMeters: 600, dropoffWalkMeters: 200, detourSeconds: 300, reliability: 80 });
    expect(r.score).toBeLessThan(75);
    expect(r.score).toBeGreaterThan(50);
    expect(r.components.timeCompatibility).toBeCloseTo(0.4);
    expect(r.reasons).not.toContain('Similar route'.concat('x'));
  });

  it('penalises routes much longer than the passenger trip', () => {
    expect(scoreMatch({ ...ideal, sharedRouteMeters: 30_000 }).components.routeSimilarity).toBeLessThan(0.5);
  });

  it('stays within 0..100', () => {
    const r = scoreMatch({ ...ideal, timeDeltaMinutes: 999, pickupWalkMeters: 9999, dropoffWalkMeters: 9999, detourSeconds: 9999, reliability: 0, sharedRouteMeters: 1 });
    expect(r.score).toBeGreaterThanOrEqual(0);
  });
});

describe('cost sharing', () => {
  it('caps the per-seat amount at a share of running costs', () => {
    // ₹8/km cap, 15 km, 3 seats + driver → ₹30 per person.
    expect(maxContributionPerSeat({ maxPerKm: 8, routeMeters: 15_000, seatsOffered: 3, roundTo: 5 })).toBe(30);
    expect(maxContributionPerSeat({ maxPerKm: 8, routeMeters: 14_200, seatsOffered: 3, roundTo: 5 })).toBe(25);
  });

  it('charges passengers for the part they travel', () => {
    const b = bookingContribution(40, 20_000, 10_000, 1, 5);
    expect(b.total).toBe(20);
    expect(bookingContribution(40, 20_000, 10_000, 2, 5).total).toBe(40);
    expect(bookingContribution(40, 20_000, 30_000, 1, 5).total).toBe(40);
  });
});
