import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { REDIS } from '../src/infra/redis/redis.module.js';

const kochi = {
  id: '01900000-0000-7000-8000-000000000001',
  slug: 'kochi',
  name: 'Kochi',
  state: 'Kerala',
  countryCode: 'IN',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  locales: ['en-IN', 'ml-IN'],
  supportedVehicleTypes: ['CAR', 'BIKE'],
  centerLat: 10.0159,
  centerLng: 76.3419,
  boundaryGeoJson: { type: 'Polygon', coordinates: [] },
  isActive: true,
  launchedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  policy: { bookingMode: 'DISABLED' },
};

describe('TripMate API (e2e, faked data stores)', () => {
  let app: INestApplication<App>;
  const prisma = {
    city: {
      findMany: vi.fn(async () => [kochi]),
      findFirst: vi.fn(async ({ where }: { where: { slug: string } }) =>
        where.slug === 'kochi' ? kochi : null,
      ),
    },
    $queryRaw: vi.fn(async () => [{ postgis: '3.5.0' }]),
    $disconnect: vi.fn(),
  };
  const redis = { ping: vi.fn(async () => 'PONG'), disconnect: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(REDIS)
      .useValue(redis)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('health', () => {
    it('GET /api/health/live', async () => {
      await request(app.getHttpServer()).get('/api/health/live').expect(200, { status: 'ok' });
    });

    it('GET /api/health/ready reports dependencies', async () => {
      const res = await request(app.getHttpServer()).get('/api/health/ready').expect(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.checks.database.status).toBe('ok');
      expect(res.body.checks.redis.status).toBe('ok');
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('returns 503 without leaking error details when a dependency is down', async () => {
      prisma.$queryRaw.mockRejectedValueOnce(
        new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2'),
      );
      const res = await request(app.getHttpServer()).get('/api/health/ready').expect(503);
      expect(res.body.status).toBe('down');
      expect(res.body.checks.database).toEqual({ status: 'down', message: 'unreachable' });
      expect(JSON.stringify(res.body)).not.toContain('hunter2');
    });
  });

  describe('cities', () => {
    it('GET /api/v1/cities lists public city config', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/cities').expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({
        slug: 'kochi',
        bookingMode: 'DISABLED',
        center: { lat: 10.0159 },
      });
      expect(res.body[0]).not.toHaveProperty('boundaryGeoJson');
      expect(res.headers['cache-control']).toContain('max-age=300');
    });

    it('maps an unreachable database to 503 with Retry-After', async () => {
      const err = Object.assign(new Error("Can't reach database server"), {
        name: 'PrismaClientKnownRequestError',
        code: 'P1001',
      });
      prisma.city.findMany.mockRejectedValueOnce(err);
      const res = await request(app.getHttpServer()).get('/api/v1/cities').expect(503);
      expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(res.headers['retry-after']).toBe('5');
      expect(JSON.stringify(res.body)).not.toContain('database server');
    });

    it('maps raw driver connection errors to 503', async () => {
      const err = Object.assign(new Error('Invalid invocation'), {
        name: 'PrismaClientKnownRequestError',
        code: 'ECONNREFUSED',
      });
      prisma.city.findMany.mockRejectedValueOnce(err);
      await request(app.getHttpServer()).get('/api/v1/cities').expect(503);
    });

    it('GET /api/v1/cities/:slug returns a 404 envelope for unknown cities', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/cities/mumbai').expect(404);
      expect(res.body.error).toMatchObject({ code: 'CITY_NOT_FOUND', message: 'City not found' });
      expect(res.body.error.requestId).toBeTruthy();
    });

    it('validates path params with the shared Zod schema', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/cities/Not_A_Slug!').expect(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
      expect(Array.isArray(res.body.error.details)).toBe(true);
    });
  });

  describe('HTTP pipeline', () => {
    it('echoes a valid x-request-id', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/health/live')
        .set('x-request-id', 'test-req-0001');
      expect(res.headers['x-request-id']).toBe('test-req-0001');
    });

    it('sets security headers and hides the framework', async () => {
      const res = await request(app.getHttpServer()).get('/api/health/live');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['strict-transport-security']).toBeDefined();
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('returns the error envelope for unknown routes', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/nope').expect(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('requires the version prefix on versioned routes', async () => {
      await request(app.getHttpServer()).get('/api/cities').expect(404);
    });

    it('rejects oversized JSON bodies', async () => {
      const big = JSON.stringify({ x: 'a'.repeat(200_000) });
      const res = await request(app.getHttpServer())
        .post('/api/v1/cities')
        .set('content-type', 'application/json')
        .send(big);
      expect(res.status).toBe(413);
    });
  });
});
