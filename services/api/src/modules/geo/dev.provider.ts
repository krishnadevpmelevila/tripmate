import { encodePolyline, haversineMeters } from '@tripmate/shared';
import type { Place, PlaceSuggestion, RouteOption } from '@tripmate/types';
import type { LatLng, PlacesProvider, RoutingProvider } from './geo.types.js';

/** Typical road distance vs straight line, and average urban speed (≈25 km/h). */
const ROAD_FACTOR = 1.3;
const SPEED_MPS = 6.9;

/**
 * DEVELOPMENT ONLY. Straight-line "routes" (densified so spatial matching works) with road-like
 * distances and times. Flagged `approximate` everywhere it is shown; config validation refuses it
 * in staging/production.
 */
export class DevApproxProvider implements RoutingProvider, PlacesProvider {
  readonly name = 'dev-approx';
  readonly approximate = true;

  async routes(origin: LatLng, destination: LatLng): Promise<RouteOption[]> {
    const straight = haversineMeters(origin, destination);
    const steps = Math.max(1, Math.ceil(straight / 200));
    const points = Array.from({ length: steps + 1 }, (_, i) => ({
      lat: origin.lat + ((destination.lat - origin.lat) * i) / steps,
      lng: origin.lng + ((destination.lng - origin.lng) * i) / steps,
    }));
    const distanceMeters = Math.round(straight * ROAD_FACTOR);
    return [
      {
        index: 0,
        polyline: encodePolyline(points),
        distanceMeters,
        durationSeconds: Math.round(distanceMeters / SPEED_MPS),
        summary: 'Approximate route (development)',
      },
    ];
  }

  async via(points: LatLng[]): Promise<{ distanceMeters: number; durationSeconds: number }> {
    let straight = 0;
    for (let i = 1; i < points.length; i++) straight += haversineMeters(points[i - 1]!, points[i]!);
    const distanceMeters = Math.round(straight * ROAD_FACTOR);
    return { distanceMeters, durationSeconds: Math.round(distanceMeters / SPEED_MPS) };
  }

  async autocomplete(query: string): Promise<PlaceSuggestion[]> {
    const q = query.toLowerCase();
    return KOCHI_GAZETTEER.filter((p) => [p.name, p.locality, ...(p.aliases ?? [])].some((s) => s.toLowerCase().includes(q)))
      .slice(0, 6)
      .map((p) => ({ placeId: `dev:${p.id}`, title: p.name, subtitle: `${p.locality}, Kochi` }));
  }

  async details(placeId: string): Promise<Place | null> {
    const p = KOCHI_GAZETTEER.find((g) => `dev:${g.id}` === placeId);
    return p ? { placeId, name: p.name, address: `${p.name}, ${p.locality}, Kochi, Kerala`, locality: p.locality, lat: p.lat, lng: p.lng } : null;
  }

  async nearest(point: LatLng): Promise<{ name: string; locality: string | null } | null> {
    let best: { name: string; locality: string; d: number } | null = null;
    for (const g of KOCHI_GAZETTEER) {
      const d = haversineMeters(point, g);
      if (!best || d < best.d) best = { name: g.name, locality: g.locality, d };
    }
    return best && best.d <= 2000 ? { name: best.name, locality: best.locality } : null;
  }
}

/** Approximate coordinates of well-known Kochi places, for development without a Maps key. */
const KOCHI_GAZETTEER: { id: string; name: string; locality: string; lat: number; lng: number; aliases?: string[] }[] = [
  { id: 'aluva-metro', name: 'Aluva Metro Station', locality: 'Aluva', lat: 10.1094, lng: 76.3497 },
  { id: 'aluva-ksrtc', name: 'Aluva KSRTC Bus Stand', locality: 'Aluva', lat: 10.1077, lng: 76.3528 },
  { id: 'angamaly-ksrtc', name: 'Angamaly KSRTC Bus Stand', locality: 'Angamaly', lat: 10.196, lng: 76.386 },
  { id: 'cial', name: 'Cochin International Airport', locality: 'Nedumbassery', lat: 10.152, lng: 76.4019, aliases: ['airport', 'cial'] },
  { id: 'kalamassery-metro', name: 'Kalamassery Metro Station', locality: 'Kalamassery', lat: 10.0583, lng: 76.3217 },
  { id: 'hmt-jn', name: 'HMT Junction', locality: 'Kalamassery', lat: 10.053, lng: 76.333 },
  { id: 'cusat', name: 'CUSAT', locality: 'Kalamassery', lat: 10.0434, lng: 76.3245, aliases: ['cochin university'] },
  { id: 'mec', name: 'Model Engineering College', locality: 'Thrikkakara', lat: 10.0288, lng: 76.328, aliases: ['mec'] },
  { id: 'lulu', name: 'Lulu Mall', locality: 'Edappally', lat: 10.0271, lng: 76.3083 },
  { id: 'edappally-jn', name: 'Edappally Junction', locality: 'Edappally', lat: 10.0249, lng: 76.3098 },
  { id: 'palarivattom', name: 'Palarivattom Junction', locality: 'Palarivattom', lat: 10.004, lng: 76.307 },
  { id: 'kaloor', name: 'Kaloor Stadium', locality: 'Kaloor', lat: 9.9971, lng: 76.2994, aliases: ['jln stadium'] },
  { id: 'mg-road', name: 'MG Road Metro Station', locality: 'Ernakulam', lat: 9.9832, lng: 76.2822 },
  { id: 'marine-drive', name: 'Marine Drive', locality: 'Ernakulam', lat: 9.9771, lng: 76.2773 },
  { id: 'ekm-south', name: 'Ernakulam Junction (South) Railway Station', locality: 'Ernakulam', lat: 9.9693, lng: 76.2913, aliases: ['south station'] },
  { id: 'ekm-north', name: 'Ernakulam Town (North) Railway Station', locality: 'Ernakulam', lat: 9.9905, lng: 76.2876, aliases: ['north station'] },
  { id: 'kadavanthra', name: 'Kadavanthra Junction', locality: 'Kadavanthra', lat: 9.9661, lng: 76.2985 },
  { id: 'panampilly', name: 'Panampilly Nagar', locality: 'Panampilly Nagar', lat: 9.9625, lng: 76.2945 },
  { id: 'vyttila-hub', name: 'Vyttila Mobility Hub', locality: 'Vyttila', lat: 9.9673, lng: 76.3197 },
  { id: 'kundannoor', name: 'Kundannoor Junction', locality: 'Maradu', lat: 9.944, lng: 76.32 },
  { id: 'tripunithura', name: 'Tripunithura Statue Junction', locality: 'Tripunithura', lat: 9.95, lng: 76.346 },
  { id: 'vazhakkala', name: 'Vazhakkala', locality: 'Kakkanad', lat: 10.012, lng: 76.336 },
  { id: 'collectorate', name: 'Kakkanad Civil Station', locality: 'Kakkanad', lat: 10.0158, lng: 76.3418, aliases: ['collectorate'] },
  { id: 'infopark-1', name: 'Infopark Phase 1', locality: 'Kakkanad', lat: 10.0103, lng: 76.3626 },
  { id: 'infopark-2', name: 'Infopark Phase 2', locality: 'Kakkanad', lat: 10.0074, lng: 76.3744 },
  { id: 'smartcity', name: 'SmartCity Kochi', locality: 'Kakkanad', lat: 10.0167, lng: 76.3731 },
  { id: 'fort-kochi', name: 'Fort Kochi Beach', locality: 'Fort Kochi', lat: 9.9658, lng: 76.2421 },
  { id: 'kolenchery', name: 'Kolenchery', locality: 'Kolenchery', lat: 9.981, lng: 76.474 },
  { id: 'perumbavoor', name: 'Perumbavoor KSRTC', locality: 'Perumbavoor', lat: 10.115, lng: 76.477 },
];
