import { upcomingDepartures } from './occurrences.js';

describe('upcomingDepartures', () => {
  // Tuesday 24 Nov 2026, 10:00 IST.
  const now = new Date('2026-11-24T04:30:00Z');
  const rule = { days: ['MON', 'TUE', 'WED', 'THU', 'FRI'] as const, time: '08:00', startDate: '2026-11-01', endDate: null };

  it('generates weekday departures in the city timezone, skipping ones already past', () => {
    const out = upcomingDepartures({ ...rule, days: [...rule.days] }, 'Asia/Kolkata', now, 7);
    // Today's 08:00 has passed; next is Wed 25 → Tue 1 Dec (5 weekdays within 7 days).
    expect(out.map((d) => d.toISOString())).toEqual([
      '2026-11-25T02:30:00.000Z',
      '2026-11-26T02:30:00.000Z',
      '2026-11-27T02:30:00.000Z',
      '2026-11-30T02:30:00.000Z',
      '2026-12-01T02:30:00.000Z',
    ]);
  });

  it('respects start and end dates', () => {
    const out = upcomingDepartures({ days: ['WED', 'FRI'], time: '18:00', startDate: '2026-11-27', endDate: '2026-12-02' }, 'Asia/Kolkata', now, 14);
    expect(out.map((d) => d.toISOString())).toEqual(['2026-11-27T12:30:00.000Z', '2026-12-02T12:30:00.000Z']);
  });

  it('keeps today’s departure when it is still far enough ahead', () => {
    const out = upcomingDepartures({ days: ['TUE'], time: '18:00', startDate: '2026-11-01', endDate: null }, 'Asia/Kolkata', now, 6);
    expect(out[0]?.toISOString()).toBe('2026-11-24T12:30:00.000Z');
  });
});
