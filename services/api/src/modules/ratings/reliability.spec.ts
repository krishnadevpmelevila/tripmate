import { reliabilityScore } from './reliability.js';

describe('reliabilityScore', () => {
  it('starts at 100 for new members', () => expect(reliabilityScore(0, 0, 0)).toBe(100));
  it('softens a single early slip', () => expect(reliabilityScore(0, 1, 0)).toBeCloseTo(83.33));
  it('weighs no-shows twice as heavily as late cancellations', () => {
    expect(reliabilityScore(20, 0, 1)).toBeLessThan(reliabilityScore(20, 1, 0));
  });
  it('rewards a long clean record', () => expect(reliabilityScore(95, 2, 0)).toBeGreaterThan(97));
});
