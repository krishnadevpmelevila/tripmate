import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import type { AuthTokens, OtpRequestResponse, SignInResponse } from '@tripmate/types';
import {
  otpRequestBody,
  otpVerifyBody,
  recoveryPhoneRequestBody,
  recoveryPhoneVerifyBody,
  recoveryRequestBody,
  recoveryVerifyBody,
  refreshTokenBody,
  stepUpVerifyBody,
  type OtpRequestBody,
  type OtpVerifyBody,
  type RefreshTokenBody,
} from '@tripmate/validation';
import type { z } from 'zod';
import type { AuthUser, RequestContext } from '../../common/auth/auth.types.js';
import { CurrentUser, Public, ReqContext } from '../../common/auth/decorators.js';
import { AuthService } from './auth.service.js';

/** Stricter per-IP limit for every auth endpoint, on top of the OTP-specific limits. */
@Throttle({ default: { limit: 20, ttl: 60_000 } })
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('otp/request')
  @HttpCode(202)
  requestOtp(@Body({ schema: otpRequestBody }) body: OtpRequestBody, @ReqContext() ctx: RequestContext): Promise<OtpRequestResponse> {
    return this.auth.requestLoginCode(body.phone, body.deviceId, ctx);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  verifyOtp(@Body({ schema: otpVerifyBody }) body: OtpVerifyBody, @ReqContext() ctx: RequestContext): Promise<SignInResponse> {
    return this.auth.signIn(body.phone, body.otp, body.device, ctx);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body({ schema: refreshTokenBody }) body: RefreshTokenBody, @ReqContext() ctx: RequestContext): Promise<AuthTokens> {
    return this.auth.refresh(body.refreshToken, ctx);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.logout(user.sessionId);
  }

  @Post('logout-all')
  @HttpCode(204)
  async logoutAll(@CurrentUser() user: AuthUser, @ReqContext() ctx: RequestContext): Promise<void> {
    await this.auth.logoutAll(user.userId, ctx);
  }

  @Post('step-up/request')
  @HttpCode(202)
  requestStepUp(@CurrentUser() user: AuthUser, @ReqContext() ctx: RequestContext): Promise<OtpRequestResponse> {
    return this.auth.requestStepUp(user.userId, ctx);
  }

  @Post('step-up/verify')
  @HttpCode(200)
  verifyStepUp(@CurrentUser() user: AuthUser, @Body({ schema: stepUpVerifyBody }) body: { otp: string }) {
    return this.auth.verifyStepUp(user.userId, user.sessionId, body.otp);
  }

  @Public()
  @Post('recovery/request')
  @HttpCode(202)
  requestRecovery(@Body({ schema: recoveryRequestBody }) body: z.infer<typeof recoveryRequestBody>, @ReqContext() ctx: RequestContext) {
    return this.auth.requestRecovery(body.email, ctx);
  }

  @Public()
  @Post('recovery/verify')
  @HttpCode(200)
  verifyRecovery(@Body({ schema: recoveryVerifyBody }) body: z.infer<typeof recoveryVerifyBody>) {
    return this.auth.verifyRecovery(body.email, body.code);
  }

  @Public()
  @Post('recovery/phone/request')
  @HttpCode(202)
  requestRecoveryPhone(@Body({ schema: recoveryPhoneRequestBody }) body: z.infer<typeof recoveryPhoneRequestBody>, @ReqContext() ctx: RequestContext) {
    return this.auth.requestRecoveryPhone(body.recoveryToken, body.phone, ctx);
  }

  @Public()
  @Post('recovery/phone/verify')
  @HttpCode(200)
  completeRecovery(@Body({ schema: recoveryPhoneVerifyBody }) body: z.infer<typeof recoveryPhoneVerifyBody>, @ReqContext() ctx: RequestContext): Promise<SignInResponse> {
    return this.auth.completeRecovery(body.recoveryToken, body.phone, body.otp, body.device, ctx);
  }
}
