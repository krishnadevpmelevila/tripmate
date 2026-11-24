import { useMutation } from '@tanstack/react-query';
import type { OtpRequestResponse, SignInResponse } from '@tripmate/types';
import { apiFetch } from '@/lib/api/client';
import { completeSignIn, endSession } from '@/lib/auth/session';
import { getDeviceId, getDeviceInfo } from '@/lib/device';

export function useRequestOtp() {
  return useMutation({
    mutationFn: async (phone: string) =>
      apiFetch<OtpRequestResponse>('/api/v1/auth/otp/request', {
        method: 'POST',
        auth: false,
        body: { phone, deviceId: await getDeviceId() },
      }),
  });
}

export function useVerifyOtp() {
  return useMutation({
    mutationFn: async ({ phone, otp }: { phone: string; otp: string }) =>
      apiFetch<SignInResponse>('/api/v1/auth/otp/verify', {
        method: 'POST',
        auth: false,
        body: { phone, otp, device: await getDeviceInfo() },
      }),
    onSuccess: (res) => completeSignIn(res, res.user),
  });
}

/** Signs out this device. Clears local state even if the server can't be reached. */
export async function signOut(everywhere = false): Promise<void> {
  try {
    await apiFetch(everywhere ? '/api/v1/auth/logout-all' : '/api/v1/auth/logout', { method: 'POST' });
  } finally {
    await endSession();
  }
}

export function useStepUp() {
  const request = useMutation({
    mutationFn: () => apiFetch<OtpRequestResponse>('/api/v1/auth/step-up/request', { method: 'POST' }),
  });
  const verify = useMutation({
    mutationFn: (otp: string) => apiFetch<{ validForSeconds: number }>('/api/v1/auth/step-up/verify', { method: 'POST', body: { otp } }),
  });
  return { request, verify };
}
