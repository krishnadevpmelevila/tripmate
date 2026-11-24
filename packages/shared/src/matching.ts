/**
 * Match scoring. Pure function so the API, tests and (later) offline analysis share one formula.
 * Each component is normalised to 0..1; the weighted sum is scaled to 0..100.
 */

export interface MatchingWeights {
  routeSimilarity: number;
  timeCompatibility: number;
  detour: number;
  pickupConvenience: number;
  reliability: number;
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  routeSimilarity: 0.35,
  timeCompatibility: 0.25,
  detour: 0.2,
  pickupConvenience: 0.1,
  reliability: 0.1,
};

export interface MatchInput {
  /** Straight-line distance of the passenger's own trip, metres. */
  passengerDirectMeters: number;
  /** Length of the driver's route between pickup and drop-off, metres. */
  sharedRouteMeters: number;
  /** Minutes between when the passenger wants to leave and when the driver reaches the pickup. */
  timeDeltaMinutes: number;
  /** Minutes of tolerance: passenger window + driver departure window. */
  timeToleranceMinutes: number;
  /** Extra driving the driver must do for this passenger, seconds (0 when pickup and drop are on the route). */
  detourSeconds: number;
  maxDetourSeconds: number;
  pickupWalkMeters: number;
  dropoffWalkMeters: number;
  maxWalkMeters: number;
  /** Driver reliability 0–100. */
  reliability: number;
}

export interface MatchScore {
  score: number;
  components: Record<keyof MatchingWeights, number>;
  reasons: string[];
}

/** Roads are longer than straight lines; ~1.3× is typical for urban Kerala. */
const ROAD_FACTOR = 1.3;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function scoreMatch(input: MatchInput, weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS): MatchScore {
  const expected = Math.max(1, input.passengerDirectMeters * ROAD_FACTOR);
  const shared = Math.max(1, input.sharedRouteMeters);
  const components = {
    routeSimilarity: clamp01(Math.min(shared, expected) / Math.max(shared, expected)),
    timeCompatibility: clamp01(1 - Math.abs(input.timeDeltaMinutes) / Math.max(1, input.timeToleranceMinutes)),
    detour: input.maxDetourSeconds <= 0 ? (input.detourSeconds > 0 ? 0 : 1) : clamp01(1 - input.detourSeconds / input.maxDetourSeconds),
    pickupConvenience: clamp01(1 - (input.pickupWalkMeters + input.dropoffWalkMeters) / Math.max(1, 2 * input.maxWalkMeters)),
    reliability: clamp01(input.reliability / 100),
  };
  const total = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
  const weighted = (Object.keys(weights) as (keyof MatchingWeights)[]).reduce((sum, k) => sum + weights[k] * components[k], 0) / total;

  const reasons: string[] = [];
  if (components.routeSimilarity >= 0.8) reasons.push('Similar route');
  if (input.pickupWalkMeters <= 300) reasons.push(input.pickupWalkMeters < 50 ? 'Pickup at your start' : `Pickup ${Math.round(input.pickupWalkMeters / 10) * 10} m away`);
  const delta = Math.round(input.timeDeltaMinutes);
  if (Math.abs(delta) <= 10) reasons.push(delta === 0 ? 'Leaves when you want' : `Leaves ${Math.abs(delta)} min ${delta > 0 ? 'after' : 'before'} you want`);
  if (input.detourSeconds <= 180) reasons.push(input.detourSeconds === 0 ? 'No detour for the driver' : 'Small detour');
  if (input.reliability >= 95) reasons.push('Reliable driver');

  return { score: Math.round(weighted * 100), components, reasons };
}
