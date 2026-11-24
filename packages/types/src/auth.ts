import type { DevicePlatform } from './enums.js';
import type { Me } from './users.js';

export interface AuthTokens {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

export interface OtpRequestResponse {
  /** Seconds until the code expires. */
  expiresInSeconds: number;
  /** Seconds before another code can be requested. */
  resendAfterSeconds: number;
}

export interface SignInResponse extends AuthTokens {
  user: Me;
  isNewUser: boolean;
  /** True when signing in cancelled a pending account deletion. */
  deletionCancelled: boolean;
}

export interface DeviceInfo {
  id: string;
  name?: string;
  platform: DevicePlatform;
  appVersion?: string;
}

export interface SessionSummary {
  id: string;
  deviceName: string | null;
  platform: DevicePlatform | null;
  appVersion: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}
