import { HttpException, HttpStatus, Inject, Injectable, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { OtpRequestResponse } from '@tripmate/types';
import type { Redis } from 'ioredis';
import { PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';
import { CryptoService } from '../../infra/crypto/crypto.service.js';
import { EMAIL_SENDER, SMS_SENDER, maskPhone, type EmailSender, type SmsSender } from '../../infra/messaging/messaging.js';
import { REDIS } from '../../infra/redis/redis.module.js';

export type OtpPurpose = 'login' | 'step-up' | 'recovery-phone' | 'email-verify' | 'recovery-email';

export const OTP_TTL_SECONDS = 300;
export const OTP_RESEND_SECONDS = 30;
export const OTP_MAX_ATTEMPTS = 5;
const LIMITS = { perDestinationPerHour: 5, perIpPerHour: 30, perDevicePerHour: 10 };

export interface OtpRequest {
  purpose: OtpPurpose;
  /** E.164 phone or lower-cased email. */
  destination: string;
  channel: 'sms' | 'email';
  ip: string | null;
  deviceId?: string;
}

function tooMany(code: string, message: string, retryAfterSeconds: number): HttpException {
  return new HttpException({ code, message, details: { retryAfterSeconds } }, HttpStatus.TOO_MANY_REQUESTS);
}

/**
 * One-time codes for sign-in, step-up, recovery and email verification.
 * Codes are stored only as HMACs bound to purpose + destination, expire after 5 minutes,
 * allow 5 attempts, and are never logged. Redis keys use a hash of the destination, not the
 * raw phone/email. Every limit fails closed: if Redis is down, no codes are issued.
 */
@Injectable()
export class OtpService {
  private readonly devPhones: Set<string>;
  private readonly devOtp: string | undefined;

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly crypto: CryptoService,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OtpService.name);
    // Config validation rejects these outside development/test.
    this.devPhones = new Set(config.get('DEV_TEST_PHONES') ?? []);
    this.devOtp = config.get('DEV_TEST_OTP');
  }

  private keys(purpose: OtpPurpose, destination: string) {
    const d = this.crypto.hash(destination, 'otp-destination');
    return { code: `otp:code:${purpose}:${d}`, attempts: `otp:attempts:${purpose}:${d}`, cooldown: `otp:cooldown:${purpose}:${d}`, rate: `otp:rate:dest:${d}` };
  }

  private isDevTestPhone(destination: string, channel: 'sms' | 'email'): boolean {
    return channel === 'sms' && !!this.devOtp && this.devPhones.has(destination);
  }

  async request(req: OtpRequest): Promise<OtpRequestResponse> {
    const k = this.keys(req.purpose, req.destination);
    try {
      const cooldown = await this.redis.set(k.cooldown, '1', 'EX', OTP_RESEND_SECONDS, 'NX');
      if (cooldown !== 'OK') {
        const ttl = await this.redis.ttl(k.cooldown);
        throw tooMany('OTP_COOLDOWN', 'Please wait before requesting another code.', Math.max(ttl, 1));
      }
      await this.enforceHourly(k.rate, LIMITS.perDestinationPerHour);
      if (req.ip) await this.enforceHourly(`otp:rate:ip:${this.crypto.hash(req.ip, 'ip')}`, LIMITS.perIpPerHour);
      if (req.deviceId) await this.enforceHourly(`otp:rate:device:${this.crypto.hash(req.deviceId, 'device')}`, LIMITS.perDevicePerHour);
    } catch (err) {
      if (err instanceof HttpException) throw err;
      throw this.unavailable(err);
    }

    const devTest = this.isDevTestPhone(req.destination, req.channel);
    const code = devTest ? this.devOtp! : this.crypto.otp();
    try {
      await this.redis
        .multi()
        .set(k.code, this.crypto.hash(code, `otp:${req.purpose}:${req.destination}`), 'EX', OTP_TTL_SECONDS)
        .del(k.attempts)
        .exec();
    } catch (err) {
      throw this.unavailable(err);
    }

    if (devTest) {
      this.logger.info({ to: maskPhone(req.destination), purpose: req.purpose }, 'Development test phone: code not sent');
    } else if (req.channel === 'sms') {
      await this.sms.send(req.destination, `${code} is your TripMate code. It expires in 5 minutes. Never share it with anyone.`);
    } else {
      await this.email.send({
        to: req.destination,
        subject: 'Your TripMate code',
        text: `${code} is your TripMate verification code. It expires in 5 minutes.\n\nIf you didn't ask for this, you can ignore this email.`,
      });
    }
    return { expiresInSeconds: OTP_TTL_SECONDS, resendAfterSeconds: OTP_RESEND_SECONDS };
  }

  /** Throws unless the code is correct. A correct code can be used once. */
  async verify(purpose: OtpPurpose, destination: string, code: string): Promise<void> {
    const k = this.keys(purpose, destination);
    let stored: string | null;
    let attempts: number;
    try {
      stored = await this.redis.get(k.code);
      if (!stored) {
        throw new BadRequestException({ code: 'OTP_EXPIRED', message: 'This code has expired. Request a new one.' });
      }
      attempts = await this.redis.incr(k.attempts);
      if (attempts === 1) await this.redis.expire(k.attempts, OTP_TTL_SECONDS);
    } catch (err) {
      if (err instanceof HttpException) throw err;
      throw this.unavailable(err);
    }
    if (attempts > OTP_MAX_ATTEMPTS) {
      await this.redis.del(k.code, k.attempts).catch(() => undefined);
      throw tooMany('OTP_LOCKED', 'Too many incorrect attempts. Request a new code.', 0);
    }
    if (!this.crypto.equals(stored, this.crypto.hash(code, `otp:${purpose}:${destination}`))) {
      const remaining = OTP_MAX_ATTEMPTS - attempts;
      throw new BadRequestException({
        code: 'OTP_INVALID',
        message: remaining > 0 ? 'That code is incorrect.' : 'That code is incorrect. Request a new code.',
        details: { attemptsRemaining: remaining },
      });
    }
    // Single use: only the first concurrent verifier gets past this delete.
    const removed = await this.redis.del(k.code);
    await this.redis.del(k.attempts).catch(() => undefined);
    if (removed !== 1) throw new BadRequestException({ code: 'OTP_EXPIRED', message: 'This code has expired. Request a new one.' });
  }

  private async enforceHourly(key: string, limit: number): Promise<void> {
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, 3600);
    if (count > limit) {
      const ttl = await this.redis.ttl(key);
      throw tooMany('OTP_RATE_LIMITED', 'Too many codes requested. Try again later.', Math.max(ttl, 1));
    }
  }

  private unavailable(err: unknown): ServiceUnavailableException {
    this.logger.error({ err: (err as Error).message }, 'OTP store unavailable');
    return new ServiceUnavailableException({ code: 'SERVICE_UNAVAILABLE', message: "We can't send codes right now. Please try again shortly." });
  }
}
