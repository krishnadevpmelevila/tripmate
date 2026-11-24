import { z } from 'zod';
import { DevicePlatform } from '@tripmate/types';
import { phoneE164 } from './primitives.js';

export const otpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');

export const deviceInfo = z.object({
  id: z
    .string()
    .min(8)
    .max(128)
    .regex(/^[A-Za-z0-9._:-]+$/),
  name: z.string().trim().max(120).optional(),
  platform: z.enum(Object.values(DevicePlatform) as [DevicePlatform, ...DevicePlatform[]]),
  appVersion: z.string().trim().max(32).optional(),
});

export const otpRequestBody = z.object({ phone: phoneE164, deviceId: deviceInfo.shape.id });
export type OtpRequestBody = z.infer<typeof otpRequestBody>;

export const otpVerifyBody = z.object({ phone: phoneE164, otp: otpCode, device: deviceInfo });
export type OtpVerifyBody = z.infer<typeof otpVerifyBody>;

export const refreshTokenBody = z.object({
  refreshToken: z
    .string()
    .min(20)
    .max(256)
    .regex(/^rt_[A-Za-z0-9_-]+$/),
});
export type RefreshTokenBody = z.infer<typeof refreshTokenBody>;

export const stepUpVerifyBody = z.object({ otp: otpCode });

export const emailAddress = z
  .email('Enter a valid email address')
  .max(254)
  .transform((v) => v.trim().toLowerCase());

export const emailChangeBody = z.object({ email: emailAddress });
export const emailVerifyBody = z.object({ code: otpCode });

export const recoveryRequestBody = z.object({ email: emailAddress });
export const recoveryVerifyBody = z.object({ email: emailAddress, code: otpCode });
export const recoveryPhoneRequestBody = z.object({
  recoveryToken: z.string().min(20).max(256),
  phone: phoneE164,
});
export const recoveryPhoneVerifyBody = recoveryPhoneRequestBody.extend({ otp: otpCode, device: deviceInfo });
