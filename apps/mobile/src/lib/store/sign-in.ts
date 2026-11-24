import { create } from 'zustand';

/** The number being verified. Kept in memory rather than the URL so it never lands in web history. */
export const useSignInFlow = create<{ phone: string | null; resendAfter: number; set: (phone: string, resendAfter: number) => void }>((set) => ({
  phone: null,
  resendAfter: 30,
  set: (phone, resendAfter) => set({ phone, resendAfter }),
}));
