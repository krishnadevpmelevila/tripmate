import type { Me } from '@tripmate/types';
import { ApiError, apiFetch, refreshAccessToken } from '../api/client';
import { tokens, useSession } from './session';

/**
 * Restores a session at launch from the stored refresh token.
 * Offline launches keep the stored token so the next launch can try again.
 */
export async function restoreSession(): Promise<void> {
  try {
    if (!(await tokens.refreshToken()) || !(await refreshAccessToken())) {
      useSession.setState({ status: 'signedOut', user: null });
      return;
    }
    const user = await apiFetch<Me>('/api/v1/me');
    useSession.setState({ status: 'signedIn', user });
  } catch (err) {
    if (!(err instanceof ApiError && err.isNetworkError)) await tokens.clear();
    useSession.setState({ status: 'signedOut', user: null });
  }
}
