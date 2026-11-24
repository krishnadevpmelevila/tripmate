import { decodePolyline, haversineMeters } from '@tripmate/shared';
import { DevApproxProvider } from './dev.provider.js';
import { GoogleMapsProvider } from './google.provider.js';

const aluva = { lat: 10.1094, lng: 76.3497 };
const infopark = { lat: 10.0103, lng: 76.3626 };

describe('GoogleMapsProvider (request/response shapes; no live calls)', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it('calls computeRoutes with a field mask and parses routes', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ routes: [{ distanceMeters: 14500, duration: '1830s', description: 'Seaport-Airport Rd', polyline: { encodedPolyline: '_p~iF~ps|U' } }] }),
    );
    const routes = await new GoogleMapsProvider('key-123', fetchImpl as never).routes(aluva, infopark);
    expect(routes).toEqual([{ index: 0, polyline: '_p~iF~ps|U', distanceMeters: 14500, durationSeconds: 1830, summary: 'Seaport-Airport Rd' }]);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://routes.googleapis.com/directions/v2:computeRoutes');
    const headers = init.headers as Record<string, string>;
    expect(headers['X-Goog-Api-Key']).toBe('key-123');
    expect(headers['X-Goog-FieldMask']).toContain('routes.polyline.encodedPolyline');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ travelMode: 'DRIVE', computeAlternativeRoutes: true, origin: { location: { latLng: { latitude: 10.1094 } } } });
  });

  it('passes intermediate waypoints for detour calculations', async () => {
    const fetchImpl = vi.fn(async () => json({ routes: [{ distanceMeters: 16000, duration: '2100s' }] }));
    const r = await new GoogleMapsProvider('k', fetchImpl as never).via([aluva, { lat: 10.05, lng: 76.33 }, infopark]);
    expect(r).toEqual({ distanceMeters: 16000, durationSeconds: 2100 });
    expect(JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).intermediates).toHaveLength(1);
  });

  it('maps Places autocomplete and details', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ suggestions: [{ placePrediction: { placeId: 'ChIJ1', structuredFormat: { mainText: { text: 'Infopark' }, secondaryText: { text: 'Kakkanad, Kochi' } } } }] }))
      .mockResolvedValueOnce(
        json({
          id: 'ChIJ1',
          displayName: { text: 'Infopark' },
          formattedAddress: 'Infopark, Kakkanad, Kochi, Kerala',
          location: { latitude: 10.01, longitude: 76.36 },
          addressComponents: [{ longText: 'Kakkanad', types: ['sublocality_level_1'] }],
        }),
      );
    const g = new GoogleMapsProvider('k', fetchImpl);
    expect(await g.autocomplete('infop', { regionCode: 'IN' })).toEqual([{ placeId: 'ChIJ1', title: 'Infopark', subtitle: 'Kakkanad, Kochi' }]);
    expect(await g.details('ChIJ1')).toMatchObject({ name: 'Infopark', locality: 'Kakkanad', lat: 10.01 });
  });

  it('labels a GPS point with the nearest place, ranked by distance', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) =>
      json({ places: [{ displayName: { text: 'Aluva Metro Station' }, addressComponents: [{ longText: 'Aluva', types: ['locality'] }] }] }),
    );
    const near = await new GoogleMapsProvider('k', fetchImpl as never).nearest(aluva);
    expect(near).toEqual({ name: 'Aluva Metro Station', locality: 'Aluva' });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toMatch(/places:searchNearby$/);
    expect(JSON.parse(init.body as string)).toMatchObject({ maxResultCount: 1, rankPreference: 'DISTANCE' });
    expect(await new GoogleMapsProvider('k', vi.fn(async () => json({})) as never).nearest(aluva)).toBeNull();
  });

  it('turns HTTP errors into provider errors without leaking the key', async () => {
    const fetchImpl = vi.fn(async () => json({ error: { message: 'API key not valid' } }, 403));
    await expect(new GoogleMapsProvider('secret-key', fetchImpl as never).routes(aluva, infopark)).rejects.toThrow(/returned 403/);
    await expect(new GoogleMapsProvider('secret-key', fetchImpl as never).routes(aluva, infopark)).rejects.not.toThrow(/secret-key/);
  });
});

describe('DevApproxProvider', () => {
  const dev = new DevApproxProvider();

  it('labels itself approximate and returns a densified straight route', async () => {
    expect(dev.approximate).toBe(true);
    const [r] = await dev.routes(aluva, infopark);
    const pts = decodePolyline(r!.polyline);
    expect(pts.length).toBeGreaterThan(40);
    expect(r!.distanceMeters).toBeGreaterThan(haversineMeters(aluva, infopark));
    expect(r!.summary).toMatch(/Approximate/);
  });

  it('names the nearest gazetteer place, and nothing when far from all of them', async () => {
    const dev = new DevApproxProvider();
    expect(await dev.nearest({ lat: 10.1096, lng: 76.3499 })).toEqual({ name: 'Aluva Metro Station', locality: 'Aluva' });
    expect(await dev.nearest({ lat: 11.5, lng: 75.5 })).toBeNull();
  });

  it('searches the development gazetteer', async () => {
    const [first] = await dev.autocomplete('infopark');
    expect(first?.title).toBe('Infopark Phase 1');
    expect(await dev.details(first!.placeId)).toMatchObject({ locality: 'Kakkanad' });
    expect(await dev.details('dev:nowhere')).toBeNull();
  });
});
