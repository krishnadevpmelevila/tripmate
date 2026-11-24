/**
 * Reliability 0–100 over a rolling window. A prior of PRIOR completed trips keeps one early slip
 * from wrecking a new member's score; no-shows count double.
 */
export const RELIABILITY_PRIOR = 5;

export function reliabilityScore(completed: number, lateCancellations: number, noShows: number): number {
  const good = completed + RELIABILITY_PRIOR;
  return Math.round((100 * good) / (good + lateCancellations + 2 * noShows) * 100) / 100;
}
