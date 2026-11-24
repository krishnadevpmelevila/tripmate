import { bootApp, enabled, randomPhone, type Harness } from './harness.js';

describe.skipIf(!enabled)('auth (integration)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await bootApp();
  });
  afterAll(async () => {
    await h?.app.close();
  });
  beforeEach(async () => {
    await h.redis.flushdb();
    h.outbox.sms.length = 0;
    h.outbox.email.length = 0;
  });

  describe('OTP sign-in', () => {
    it('signs up a new number and never exposes the code', async () => {
      const phone = randomPhone();
      const req = await h.http().post('/api/v1/auth/otp/request').send({ phone, deviceId: 'device-abcdef12' }).expect(202);
      expect(req.body).toEqual({ expiresInSeconds: 300, resendAfterSeconds: 30 });
      expect(JSON.stringify(req.body)).not.toMatch(/\d{6}/);
      expect(h.outbox.sms).toHaveLength(1);

      // The code is stored only as an HMAC, under a key that does not contain the phone number.
      const keys = await h.redis.keys('otp:*');
      expect(keys.join(' ')).not.toContain(phone.slice(1));
      for (const k of keys.filter((k) => k.startsWith('otp:code'))) expect(await h.redis.get(k)).not.toBe(h.lastCode(phone));

      const res = await h.http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone, otp: h.lastCode(phone), device: h.device() })
        .expect(200);
      expect(res.body).toMatchObject({ isNewUser: true, deletionCancelled: false, user: { phone, profile: null } });
      expect(res.body.refreshToken).toMatch(/^rt_/);
    });

    it('returns the same response whether or not the number has an account', async () => {
      const existing = await h.signIn();
      await h.redis.flushdb();
      const a = await h.http().post('/api/v1/auth/otp/request').send({ phone: existing.phone, deviceId: 'device-abcdef12' });
      const b = await h.http().post('/api/v1/auth/otp/request').send({ phone: randomPhone(), deviceId: 'device-abcdef13' });
      expect(a.status).toBe(b.status);
      expect(a.body).toEqual(b.body);
    });

    it('enforces a resend cooldown', async () => {
      const phone = randomPhone();
      await h.http().post('/api/v1/auth/otp/request').send({ phone, deviceId: 'device-abcdef12' }).expect(202);
      const res = await h.http().post('/api/v1/auth/otp/request').send({ phone, deviceId: 'device-abcdef12' }).expect(429);
      expect(res.body.error.code).toBe('OTP_COOLDOWN');
    });

    it('locks the code after five wrong attempts', async () => {
      const phone = randomPhone();
      await h.http().post('/api/v1/auth/otp/request').send({ phone, deviceId: 'device-abcdef12' }).expect(202);
      const code = h.lastCode(phone);
      const wrong = code === '000000' ? '111111' : '000000';
      for (let i = 4; i >= 0; i--) {
        const r = await h.http().post('/api/v1/auth/otp/verify').send({ phone, otp: wrong, device: h.device() }).expect(400);
        expect(r.body.error).toMatchObject({ code: 'OTP_INVALID', details: { attemptsRemaining: i } });
      }
      await h.http().post('/api/v1/auth/otp/verify').send({ phone, otp: wrong, device: h.device() }).expect(429);
      // Even the right code no longer works.
      const r = await h.http().post('/api/v1/auth/otp/verify').send({ phone, otp: code, device: h.device() }).expect(400);
      expect(r.body.error.code).toBe('OTP_EXPIRED');
    });

    it('accepts each code once', async () => {
      const phone = randomPhone();
      await h.http().post('/api/v1/auth/otp/request').send({ phone, deviceId: 'device-abcdef12' }).expect(202);
      const body = { phone, otp: h.lastCode(phone), device: h.device() };
      const [a, b] = await Promise.all([h.http().post('/api/v1/auth/otp/verify').send(body), h.http().post('/api/v1/auth/otp/verify').send(body)]);
      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([200, 400]);
    });

    it('limits codes per number per hour', async () => {
      const phone = randomPhone();
      for (let i = 0; i < 5; i++) {
        await h.http().post('/api/v1/auth/otp/request').send({ phone, deviceId: `device-${i}xxxxxxxx` }).expect(202);
        await h.redis.del(...(await h.redis.keys('otp:cooldown:*')));
      }
      const res = await h.http().post('/api/v1/auth/otp/request').send({ phone, deviceId: 'device-9xxxxxxxx' }).expect(429);
      expect(res.body.error.code).toBe('OTP_RATE_LIMITED');
    });

    it('refuses suspended accounts', async () => {
      const s = await h.signIn();
      await h.prisma.user.update({ where: { id: s.user.id }, data: { status: 'SUSPENDED' } });
      await h.redis.flushdb();
      await h.http().post('/api/v1/auth/otp/request').send({ phone: s.phone, deviceId: 'device-abcdef12' }).expect(202);
      const res = await h.http()
        .post('/api/v1/auth/otp/verify')
        .send({ phone: s.phone, otp: h.lastCode(s.phone), device: h.device() })
        .expect(403);
      expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
      // Their existing refresh token is refused too.
      await h.http().post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken }).expect(403);
    });

    it('rate-limits auth endpoints per client', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 22; i++) {
        statuses.push((await h.http().post('/api/v1/auth/refresh').send({ refreshToken: 'rt_' + 'x'.repeat(30) })).status);
      }
      expect(statuses.filter((s) => s === 401)).toHaveLength(20);
      expect(statuses.at(-1)).toBe(429);
    });
  });

  describe('access tokens', () => {
    it('protects private routes', async () => {
      await h.http().get('/api/v1/me').expect(401);
      await h.http().get('/api/v1/me').set('Authorization', 'Bearer not-a-jwt').expect(401);
      const s = await h.signIn();
      const me = await h.http().get('/api/v1/me').set('Authorization', s.auth).expect(200);
      expect(me.body.id).toBe(s.user.id);
    });

    it('rejects a token whose signature was tampered with', async () => {
      const s = await h.signIn();
      const [head, payload, sig] = s.accessToken.split('.');
      const forged = JSON.parse(Buffer.from(payload!, 'base64url').toString());
      forged.sub = '01900000-0000-7000-8000-000000000000';
      const token = `${head}.${Buffer.from(JSON.stringify(forged)).toString('base64url')}.${sig}`;
      await h.http().get('/api/v1/me').set('Authorization', `Bearer ${token}`).expect(401);
    });
  });

  describe('refresh tokens', () => {
    it('rotates on every use', async () => {
      const s = await h.signIn();
      const r1 = await h.http().post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken }).expect(200);
      expect(r1.body.refreshToken).not.toBe(s.refreshToken);
      await h.http().get('/api/v1/me').set('Authorization', `Bearer ${r1.body.accessToken}`).expect(200);
    });

    it('revokes the whole session when a retired token is reused', async () => {
      const s = await h.signIn();
      const r1 = await h.http().post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken }).expect(200);
      // An attacker replays the stolen original token.
      await h.http().post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken }).expect(401);
      // The legitimate holder's newer tokens are now dead as well.
      await h.http().post('/api/v1/auth/refresh').send({ refreshToken: r1.body.refreshToken }).expect(401);
      const res = await h.http().get('/api/v1/me').set('Authorization', `Bearer ${r1.body.accessToken}`).expect(401);
      expect(res.body.error.code).toBe('SESSION_REVOKED');
      const audit = await h.prisma.auditLog.count({ where: { action: 'auth.refresh_token_reused', after: { path: ['userId'], equals: s.user.id } } });
      expect(audit).toBe(1);
    });

    it('stores only hashes of refresh tokens', async () => {
      const s = await h.signIn();
      const rows = await h.prisma.session.findMany({ where: { userId: s.user.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.refreshTokenHash).not.toContain(s.refreshToken.slice(3));
    });
  });

  describe('sessions', () => {
    it('signs out immediately and everywhere', async () => {
      const phone = randomPhone();
      const a = await h.signIn(phone, h.device('Pixel'));
      await h.redis.flushdb();
      const b = await h.signIn(phone, h.device('iPad'));

      const list = await h.http().get('/api/v1/me/sessions').set('Authorization', a.auth).expect(200);
      expect(list.body).toHaveLength(2);
      expect(list.body.filter((x: { current: boolean }) => x.current)).toHaveLength(1);

      await h.http().post('/api/v1/auth/logout').set('Authorization', b.auth).expect(204);
      await h.http().get('/api/v1/me').set('Authorization', b.auth).expect(401);
      await h.http().get('/api/v1/me').set('Authorization', a.auth).expect(200);

      await h.http().post('/api/v1/auth/logout-all').set('Authorization', a.auth).expect(204);
      await h.http().get('/api/v1/me').set('Authorization', a.auth).expect(401);
    });

    it("can't sign out another person's device", async () => {
      const a = await h.signIn();
      const b = await h.signIn();
      const bSessions = await h.http().get('/api/v1/me/sessions').set('Authorization', b.auth).expect(200);
      await h.http().delete(`/api/v1/me/sessions/${bSessions.body[0].id}`).set('Authorization', a.auth).expect(404);
      await h.http().get('/api/v1/me').set('Authorization', b.auth).expect(200);
    });
  });

  describe('account deletion', () => {
    it('requires step-up, signs out everywhere, and is cancelled by signing in', async () => {
      const s = await h.signIn();
      const denied = await h.http().delete('/api/v1/me').set('Authorization', s.auth).expect(403);
      expect(denied.body.error.code).toBe('STEP_UP_REQUIRED');

      await h.stepUp(s);
      const res = await h.http().delete('/api/v1/me').set('Authorization', s.auth).expect(200);
      expect(new Date(res.body.deletionScheduledFor).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
      await h.http().get('/api/v1/me').set('Authorization', s.auth).expect(401);

      await h.redis.flushdb();
      const again = await h.signIn(s.phone);
      expect(again.deletionCancelled).toBe(true);
      expect(again.user.deletionScheduledFor).toBeNull();
    });
  });

  describe('account recovery', () => {
    it('moves the account to a new number using a verified email', async () => {
      const s = await h.signIn();
      const email = `user-${s.user.id.slice(-8)}@example.com`;
      await h.stepUp(s);
      await h.http().post('/api/v1/me/email').set('Authorization', s.auth).send({ email }).expect(202);
      await h.http().post('/api/v1/me/email/verify').set('Authorization', s.auth).send({ code: h.lastCode(email) }).expect(201);

      await h.redis.flushdb();
      await h.http().post('/api/v1/auth/recovery/request').send({ email }).expect(202);
      const verified = await h.http().post('/api/v1/auth/recovery/verify').send({ email, code: h.lastCode(email) }).expect(200);
      const newPhone = randomPhone();
      await h.http().post('/api/v1/auth/recovery/phone/request').send({ recoveryToken: verified.body.recoveryToken, phone: newPhone }).expect(202);
      const done = await h.http()
        .post('/api/v1/auth/recovery/phone/verify')
        .send({ recoveryToken: verified.body.recoveryToken, phone: newPhone, otp: h.lastCode(newPhone), device: h.device() })
        .expect(200);

      expect(done.body.user).toMatchObject({ id: s.user.id, phone: newPhone });
      await h.http().get('/api/v1/me').set('Authorization', s.auth).expect(401);
      expect(h.outbox.email.at(-1)?.subject).toMatch(/phone number was changed/);
      // The recovery token is single-use.
      await h.http().post('/api/v1/auth/recovery/phone/request').send({ recoveryToken: verified.body.recoveryToken, phone: randomPhone() }).expect(400);
    });

    it('gives no hint whether an email is registered', async () => {
      const res = await h.http().post('/api/v1/auth/recovery/request').send({ email: 'nobody@example.com' }).expect(202);
      expect(res.body).toEqual({ expiresInSeconds: 300, resendAfterSeconds: 30 });
      expect(h.outbox.email).toHaveLength(0);
    });

    it('requires step-up to change the email', async () => {
      const s = await h.signIn();
      const res = await h.http().post('/api/v1/me/email').set('Authorization', s.auth).send({ email: 'x@example.com' }).expect(403);
      expect(res.body.error.code).toBe('STEP_UP_REQUIRED');
    });
  });
});
