import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BlockedUser, EmergencyContact, Me, OtpRequestResponse, SessionSummary } from '@tripmate/types';
import type { EmergencyContactBody, UpdateMeBody } from '@tripmate/validation';
import { apiFetch } from '@/lib/api/client';
import { endSession, useSession } from '@/lib/auth/session';

export const meKeys = {
  me: ['me'] as const,
  sessions: ['me', 'sessions'] as const,
  contacts: ['me', 'emergency-contacts'] as const,
  blocks: ['me', 'blocks'] as const,
};

/** The signed-in user. Seeded from the session store and kept fresh by the server. */
export function useMe() {
  const user = useSession((s) => s.user);
  return useQuery({
    queryKey: meKeys.me,
    queryFn: async ({ signal }) => {
      const me = await apiFetch<Me>('/api/v1/me', { signal });
      useSession.getState().setUser(me);
      return me;
    },
    initialData: user ?? undefined,
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateMeBody) => apiFetch<Me>('/api/v1/me', { method: 'PATCH', body }),
    onSuccess: (me) => {
      useSession.getState().setUser(me);
      qc.setQueryData(meKeys.me, me);
    },
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: () => apiFetch<{ deletionScheduledFor: string }>('/api/v1/me', { method: 'DELETE' }),
    // The server has already signed this device out.
    onSuccess: () => endSession(),
  });
}

export function useSessions() {
  return useQuery({ queryKey: meKeys.sessions, queryFn: ({ signal }) => apiFetch<SessionSummary[]>('/api/v1/me/sessions', { signal }) });
}

export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/api/v1/me/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: meKeys.sessions }),
  });
}

export function useEmergencyContacts() {
  return useQuery({ queryKey: meKeys.contacts, queryFn: ({ signal }) => apiFetch<EmergencyContact[]>('/api/v1/me/emergency-contacts', { signal }) });
}

export function useSaveEmergencyContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: EmergencyContactBody }) =>
      apiFetch<EmergencyContact>(id ? `/api/v1/me/emergency-contacts/${id}` : '/api/v1/me/emergency-contacts', {
        method: id ? 'PATCH' : 'POST',
        body,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: meKeys.contacts }),
  });
}

export function useRemoveEmergencyContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/api/v1/me/emergency-contacts/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: meKeys.contacts }),
  });
}

export function useBlocks() {
  return useQuery({ queryKey: meKeys.blocks, queryFn: ({ signal }) => apiFetch<BlockedUser[]>('/api/v1/me/blocks', { signal }) });
}

export function useUnblock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => apiFetch<void>(`/api/v1/me/blocks/${userId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: meKeys.blocks }),
  });
}

export function useEmailChange() {
  const qc = useQueryClient();
  const request = useMutation({
    mutationFn: (email: string) => apiFetch<OtpRequestResponse>('/api/v1/me/email', { method: 'POST', body: { email } }),
  });
  const verify = useMutation({
    mutationFn: (code: string) => apiFetch<{ email: string }>('/api/v1/me/email/verify', { method: 'POST', body: { code } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: meKeys.me }),
  });
  return { request, verify };
}
