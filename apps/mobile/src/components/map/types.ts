export type MarkerKind = 'origin' | 'destination' | 'pickup' | 'dropoff' | 'driver' | 'me';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: MarkerKind;
  label?: string;
}

export interface RouteMapProps {
  /** Encoded polylines; the first is drawn prominently, the rest muted. */
  routes?: string[];
  markers?: MapMarker[];
  /** Dashed walking legs (e.g. from where you are to the pickup point). */
  walks?: { from: { lat: number; lng: number }; to: { lat: number; lng: number } }[];
  /** Used when there's nothing to fit. */
  center?: { lat: number; lng: number };
  height: number;
  accessibilityLabel?: string;
}
