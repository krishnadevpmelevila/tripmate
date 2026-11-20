/**
 * Reference configuration for Kochi — production-safe, idempotent.
 *
 * Boundaries are deliberately coarse operating polygons (lng, lat), not
 * administrative borders. Refine them from the admin dashboard's service-area
 * editor before launch.
 */

type Ring = [number, number][];
const polygon = (ring: Ring) => ({ type: 'Polygon' as const, coordinates: [ring] });

/** Greater Kochi operating boundary: Angamaly (N) → Tripunithura/Udayamperoor (S), Fort Kochi (W) → Kolenchery (E). */
export const KOCHI_BOUNDARY = polygon([
  [76.18, 9.88],
  [76.47, 9.88],
  [76.5, 10.05],
  [76.45, 10.22],
  [76.33, 10.24],
  [76.2, 10.12],
  [76.18, 9.88],
]);

export const KOCHI_SERVICE_AREAS: { name: string; geoJson: ReturnType<typeof polygon> }[] = [
  {
    name: 'Kochi core',
    geoJson: KOCHI_BOUNDARY,
  },
  {
    name: 'Infopark & SmartCity (Kakkanad)',
    geoJson: polygon([
      [76.33, 9.99],
      [76.4, 9.99],
      [76.4, 10.04],
      [76.33, 10.04],
      [76.33, 9.99],
    ]),
  },
  {
    name: 'Aluva – Kalamassery corridor',
    geoJson: polygon([
      [76.28, 10.03],
      [76.38, 10.03],
      [76.38, 10.13],
      [76.28, 10.13],
      [76.28, 10.03],
    ]),
  },
];

export const DEFAULT_MATCHING_WEIGHTS = {
  routeSimilarity: 0.35,
  timeCompatibility: 0.25,
  detour: 0.2,
  pickupConvenience: 0.1,
  reliability: 0.1,
} as const;
