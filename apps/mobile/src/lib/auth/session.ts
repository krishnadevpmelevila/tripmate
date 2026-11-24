import type { AuthTokens, Me } from '@tripmate/types';
import { create } from 'zustand';
import { secureStore } from '../storage/secure';

const REFRESH_KEY = 'tripmate.refresh-token';

type Status = 'restoring' | 'signedOut' | 'signedIn';

interface SessionState {
  status: Status;
  user: Me | null;
  setUser: (user: Me) => void;
}

/** Auth state for navigation. The access token is kept in memory only; the refresh token in secure storage. */
export const useSession = create<SessionState>((set) => ({
  status: 'restoring',
  user: null,
  setUser: (user) => set({ user }),
}));

let accessToken: string | null = null;
let accessExpiresAt = 0;

export const tokens = {
  get access(): string | null {
    return accessToken && Date.now() < accessExpiresAt - 15_000 ? accessToken : null;
  },
  refreshToken: () => secureStore.get(REFRESH_KEY),
  async save(t: AuthTokens): Promise<void> {
    accessToken = t.accessToken;
    accessExpiresAt = new Date(t.accessTokenExpiresAt).getTime();
    await secureStore.set(REFRESH_KEY, t.refreshToken);
  },
  async clear(): Promise<void> {
    accessToken = null;
    accessExpiresAt = 0;
    await secureStore.remove(REFRESH_KEY);
  },
};

export async function completeSignIn(t: AuthTokens, user: Me): Promise<void> {
  await tokens.save(t);
  useSession.setState({ status: 'signedIn', user });
}

/** Local sign-out. Server-side revocation is done by the caller when possible. */
export async function endSession(): Promise<void> {
  await tokens.clear();
  useSession.setState({ status: 'signedOut', user: null });
}
