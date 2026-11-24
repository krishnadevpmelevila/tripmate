import { randomInt, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { SignInResponse } from '@tripmate/types';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/bootstrap/configure-app.js';
import { EMAIL_SENDER, SMS_SENDER } from '../../src/infra/messaging/messaging.js';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { REDIS } from '../../src/infra/redis/redis.module.js';
import { seedReference } from '../../prisma/seed/reference/seed.js';

export const enabled = !!process.env['TEST_DATABASE_URL'];
if (!enabled) console.warn('[integration tests] TEST_DATABASE_URL not set — skipping');

export interface Outbox {
  sms: { to: string; body: string }[];
  email: { to: string; subject: string; text: string }[];
}

/** Boots the full app with capturing SMS/email senders so tests can read the codes that were "sent". */
export async function bootApp() {
  const outbox: Outbox = { sms: [], email: [] };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_SENDER)
    .useValue({ name: 'capture', send: async (to: string, body: string) => void outbox.sms.push({ to, body }) })
    .overrideProvider(EMAIL_SENDER)
    .useValue({ name: 'capture', send: async (m: Outbox['email'][number]) => void outbox.email.push(m) })
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  const redis = app.get<Redis>(REDIS);
  const prisma = app.get(PrismaService);
  await seedReference(prisma);
  const http = () => request(app.getHttpServer());

  const lastCode = (to: string): string => {
    const msg = [...outbox.sms].reverse().find((m) => m.to === to) ?? [...outbox.email].reverse().find((m) => m.to === to);
    const text = msg ? ('body' in msg ? msg.body : msg.text) : '';
    const code = /\b(\d{6})\b/.exec(text)?.[1];
    if (!code) throw new Error(`No code was sent to ${to}`);
    return code;
  };

  const device = (name = 'Test phone') => ({ id: `dev-${randomUUID()}`, name, platform: 'ANDROID' as const, appVersion: '0.1.0' });

  /** Full OTP sign-in for a phone number; returns tokens and the user. */
  const signIn = async (phone = randomPhone(), dev = device()): Promise<SignInResponse & { phone: string; auth: string }> => {
    await http().post('/api/v1/auth/otp/request').send({ phone, deviceId: dev.id }).expect(202);
    const res = await http().post('/api/v1/auth/otp/verify').send({ phone, otp: lastCode(phone), device: dev }).expect(200);
    return { ...(res.body as SignInResponse), phone, auth: `Bearer ${res.body.accessToken}` };
  };

  /** Signs in and completes a profile in Kochi. */
  const onboard = async (firstName = 'Test') => {
    const s = await signIn();
    await http().patch('/api/v1/me').set('Authorization', s.auth).send({ firstName, homeCitySlug: 'kochi' }).expect(200);
    return s;
  };

  const stepUp = async (s: { auth: string; phone: string }) => {
    await http().post('/api/v1/auth/step-up/request').set('Authorization', s.auth).expect(202);
    await http().post('/api/v1/auth/step-up/verify').set('Authorization', s.auth).send({ otp: lastCode(s.phone) }).expect(200);
  };

  return { app, http, redis, prisma, outbox, lastCode, device, signIn, onboard, stepUp };
}

export type Harness = Awaited<ReturnType<typeof bootApp>>;

export function randomPhone(): string {
  return `+9197${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;
}

export function randomRegistration(): string {
  const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const l = () => letters[randomInt(0, letters.length)];
  return `KL${String(randomInt(1, 99)).padStart(2, '0')}${l()}${l()}${String(randomInt(1000, 9999))}`;
}
