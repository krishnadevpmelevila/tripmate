import { useQueryClient } from '@tanstack/react-query';
import type { ChatMessage, LocationSample } from '@tripmate/types';
import { useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_URL, refreshAccessToken } from './api/client';
import { tokens, useSession } from './auth/session';

let socket: Socket | null = null;

/** One shared, authenticated socket while signed in. REST stays the source of truth. */
function getSocket(): Socket {
  if (socket) return socket;
  socket = io(`${API_URL}/rt`, {
    transports: ['websocket'],
    auth: (cb) => {
      const t = tokens.access;
      if (t) cb({ token: t });
      else void refreshAccessToken().then((fresh) => cb({ token: fresh }));
    },
  });
  return socket;
}

export function closeSocket(): void {
  socket?.disconnect();
  socket = null;
}
useSession.subscribe((s, prev) => {
  if (prev.status === 'signedIn' && s.status !== 'signedIn') closeSocket();
});

/** Subscribes to a room while the screen is mounted and runs `on` for its events. */
function useRoom(room: string | null, handlers: Record<string, (payload: never) => void>) {
  useEffect(() => {
    if (!room) return;
    const s = getSocket();
    const join = () => s.emit('subscribe', { room });
    join();
    s.on('connect', join);
    for (const [event, fn] of Object.entries(handlers)) s.on(event, fn as (p: unknown) => void);
    return () => {
      s.off('connect', join);
      for (const [event, fn] of Object.entries(handlers)) s.off(event, fn as (p: unknown) => void);
      s.emit('unsubscribe', { room });
    };
    // Handlers are stable per room for our callers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);
}

/** Live driver location for a trip you're part of (only while it's in progress). */
export function useTripLive(tripId: string | null, enabled: boolean) {
  const qc = useQueryClient();
  useRoom(enabled && tripId ? `trip:${tripId}` : null, {
    'trip.location': (p: LocationSample & { tripId: string }) => {
      if (p.tripId === tripId) qc.setQueryData(['trip', tripId, 'location'], p);
    },
    'trip.updated': () => {
      void qc.invalidateQueries({ queryKey: ['trip', tripId] });
      void qc.invalidateQueries({ queryKey: ['booking'] });
    },
  });
}

export function useConversationLive(conversationId: string) {
  const qc = useQueryClient();
  useRoom(`conversation:${conversationId}`, {
    'message.created': (m: ChatMessage) =>
      qc.setQueryData<ChatMessage[]>(['conversation', conversationId], (prev = []) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m])),
  });
}

/** Refresh bookings and trips when the server says something changed for this user. */
export function useAccountEvents() {
  const qc = useQueryClient();
  const signedIn = useSession((s) => s.status === 'signedIn');
  useEffect(() => {
    if (!signedIn) return;
    const s = getSocket();
    const onBooking = (p: { bookingId: string }) => {
      void qc.invalidateQueries({ queryKey: ['booking', p.bookingId] });
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      void qc.invalidateQueries({ queryKey: ['trips'] });
      void qc.invalidateQueries({ queryKey: ['trip'] });
    };
    const onTrip = (p: { tripId: string }) => {
      void qc.invalidateQueries({ queryKey: ['trip', p.tripId] });
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      // Booking detail embeds trip.status, which is what switches a passenger's screen to live tracking.
      void qc.invalidateQueries({ queryKey: ['booking'] });
    };
    s.on('booking.updated', onBooking);
    s.on('trip.updated', onTrip);
    return () => {
      s.off('booking.updated', onBooking);
      s.off('trip.updated', onTrip);
    };
  }, [signedIn, qc]);
}
