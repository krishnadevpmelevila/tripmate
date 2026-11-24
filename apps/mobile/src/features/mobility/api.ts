import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Booking,
  ChatMessage,
  DriverTrip,
  DriverTripSummary,
  LocationSample,
  Place,
  PlaceSuggestion,
  ReverseGeocode,
  RideOffer,
  RoutePreview,
  SavedLocation,
  SearchResult,
} from '@tripmate/types';
import type { CancelBookingBody, CancelTripBody, CreateRideOfferBody, RatingBody, SavedLocationBody, SearchBody, SendMessageBody } from '@tripmate/validation';
import { create } from 'zustand';
import { apiFetch } from '@/lib/api/client';

export const keys = {
  places: (q: string) => ['places', q] as const,
  saved: ['me', 'saved-locations'] as const,
  offers: ['ride-offers'] as const,
  offer: (id: string) => ['ride-offers', id] as const,
  bookings: (when: string) => ['bookings', when] as const,
  booking: (id: string) => ['booking', id] as const,
  trips: (when: string) => ['trips', when] as const,
  trip: (id: string) => ['trip', id] as const,
  location: (tripId: string) => ['trip', tripId, 'location'] as const,
  messages: (id: string) => ['conversation', id] as const,
};

// ── Places & routes

export function usePlaceSearch(q: string, sessionToken: string) {
  return useQuery({
    queryKey: keys.places(q),
    queryFn: ({ signal }) => apiFetch<PlaceSuggestion[]>(`/api/v1/places/autocomplete?q=${encodeURIComponent(q)}&sessionToken=${sessionToken}`, { signal }),
    enabled: q.trim().length >= 2,
    staleTime: 5 * 60_000,
  });
}

export const fetchPlace = (placeId: string, sessionToken: string) =>
  apiFetch<Place>(`/api/v1/places/${encodeURIComponent(placeId)}?sessionToken=${sessionToken}`);

/** Names a GPS point ("Near Aluva Metro Station") so a raw position is never shown as "Current location". */
export const reverseGeocode = (p: { lat: number; lng: number }) =>
  apiFetch<ReverseGeocode>(`/api/v1/places/reverse?lat=${p.lat.toFixed(6)}&lng=${p.lng.toFixed(6)}`);

export function useRoutePreview(origin?: { lat: number; lng: number } | null, destination?: { lat: number; lng: number } | null) {
  return useQuery({
    queryKey: ['route-preview', origin?.lat, origin?.lng, destination?.lat, destination?.lng],
    queryFn: ({ signal }) => apiFetch<RoutePreview>('/api/v1/routes/preview', { method: 'POST', body: { origin, destination }, signal }),
    enabled: !!origin && !!destination,
    staleTime: 10 * 60_000,
  });
}

// ── Saved places

export function useSavedPlaces() {
  return useQuery({ queryKey: keys.saved, queryFn: ({ signal }) => apiFetch<SavedLocation[]>('/api/v1/me/saved-locations', { signal }) });
}

export function useSavePlace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: SavedLocationBody }) =>
      apiFetch<SavedLocation>(id ? `/api/v1/me/saved-locations/${id}` : '/api/v1/me/saved-locations', { method: id ? 'PATCH' : 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.saved }),
  });
}

export function useRemovePlace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/api/v1/me/saved-locations/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.saved }),
  });
}

// ── Search (results are kept in memory so ride detail can show them without another request)

interface SearchState {
  query: SearchBody | null;
  result: SearchResult | null;
  set: (query: SearchBody, result: SearchResult) => void;
}
export const useSearchStore = create<SearchState>((set) => ({ query: null, result: null, set: (query, result) => set({ query, result }) }));

export function useSearch() {
  const setResult = useSearchStore((s) => s.set);
  return useMutation({
    mutationFn: (body: SearchBody) => apiFetch<SearchResult>('/api/v1/search', { method: 'POST', body }),
    onSuccess: (result, body) => setResult(body, result),
  });
}

// ── Ride offers (driver)

export function useOffers() {
  return useQuery({ queryKey: keys.offers, queryFn: ({ signal }) => apiFetch<RideOffer[]>('/api/v1/ride-offers', { signal }) });
}

export function useOffer(id: string) {
  return useQuery({ queryKey: keys.offer(id), queryFn: ({ signal }) => apiFetch<RideOffer>(`/api/v1/ride-offers/${id}`, { signal }) });
}

export function useCreateOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRideOfferBody) => apiFetch<RideOffer>('/api/v1/ride-offers', { method: 'POST', body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.offers });
      void qc.invalidateQueries({ queryKey: ['trips'] });
    },
  });
}

export function useOfferStatus(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (action: 'pause' | 'resume' | 'end') =>
      apiFetch<RideOffer>(action === 'end' ? `/api/v1/ride-offers/${id}` : `/api/v1/ride-offers/${id}/${action}`, { method: action === 'end' ? 'DELETE' : 'POST' }),
    onSuccess: (offer) => {
      qc.setQueryData(keys.offer(id), offer);
      void qc.invalidateQueries({ queryKey: keys.offers });
      void qc.invalidateQueries({ queryKey: ['trips'] });
    },
  });
}

// ── Bookings (passenger and driver)

export function useBookings(when: 'upcoming' | 'past') {
  return useQuery({ queryKey: keys.bookings(when), queryFn: ({ signal }) => apiFetch<Booking[]>(`/api/v1/bookings?when=${when}`, { signal }) });
}

export function useBooking(id: string) {
  return useQuery({ queryKey: keys.booking(id), queryFn: ({ signal }) => apiFetch<Booking>(`/api/v1/bookings/${id}`, { signal }) });
}

function useBookingMutation<T>(fn: (arg: T) => Promise<Booking>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (b) => {
      qc.setQueryData(keys.booking(b.id), b);
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      void qc.invalidateQueries({ queryKey: keys.trip(b.trip.id) });
      void qc.invalidateQueries({ queryKey: ['trips'] });
    },
  });
}

export const useRequestSeat = () =>
  useBookingMutation((body: { matchId: string; seats: number; message: string | null }) => apiFetch<Booking>('/api/v1/bookings', { method: 'POST', body }));
export const useAcceptBooking = () => useBookingMutation((id: string) => apiFetch<Booking>(`/api/v1/bookings/${id}/accept`, { method: 'POST' }));
export const useRejectBooking = () => useBookingMutation((id: string) => apiFetch<Booking>(`/api/v1/bookings/${id}/reject`, { method: 'POST', body: { note: null } }));
export const useConfirmBooking = () => useBookingMutation((id: string) => apiFetch<Booking>(`/api/v1/bookings/${id}/confirm`, { method: 'POST' }));
export const useCancelBooking = () =>
  useBookingMutation(({ id, body }: { id: string; body: CancelBookingBody }) => apiFetch<Booking>(`/api/v1/bookings/${id}/cancel`, { method: 'POST', body }));

export function useRate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ bookingId, body }: { bookingId: string; body: RatingBody }) => apiFetch<{ ok: true }>(`/api/v1/bookings/${bookingId}/rating`, { method: 'POST', body }),
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: keys.booking(v.bookingId) }),
  });
}

// ── Trips (driver)

export function useDriverTrips(when: 'upcoming' | 'past') {
  return useQuery({ queryKey: keys.trips(when), queryFn: ({ signal }) => apiFetch<DriverTripSummary[]>(`/api/v1/trips?when=${when}`, { signal }) });
}

export function useDriverTrip(id: string) {
  return useQuery({ queryKey: keys.trip(id), queryFn: ({ signal }) => apiFetch<DriverTrip>(`/api/v1/trips/${id}`, { signal }) });
}

export function useTripAction(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { kind: 'start' | 'complete' } | { kind: 'cancel'; body: CancelTripBody } | { kind: 'step'; bookingId: string; step: 'arrived' | 'picked-up' | 'dropped-off' }) =>
      a.kind === 'step'
        ? apiFetch<DriverTrip>(`/api/v1/trips/${id}/bookings/${a.bookingId}/${a.step}`, { method: 'POST' })
        : apiFetch<DriverTrip>(`/api/v1/trips/${id}/${a.kind}`, { method: 'POST', ...(a.kind === 'cancel' ? { body: a.body } : {}) }),
    onSuccess: (trip) => {
      qc.setQueryData(keys.trip(id), trip);
      void qc.invalidateQueries({ queryKey: ['trips'] });
    },
  });
}

export function useLatestLocation(tripId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.location(tripId),
    queryFn: ({ signal }) => apiFetch<LocationSample | null>(`/api/v1/trips/${tripId}/location`, { signal }),
    enabled,
    // The socket pushes updates; this is the fallback when it isn't connected.
    refetchInterval: enabled ? 15_000 : false,
  });
}

export const sendLocation = (tripId: string, sample: { lat: number; lng: number; accuracyMeters: number | null; headingDegrees: number | null; speedMps: number | null; recordedAt: string }) =>
  apiFetch<void>(`/api/v1/trips/${tripId}/location`, { method: 'POST', body: sample });

// ── Chat

export function useMessages(conversationId: string) {
  return useQuery({
    queryKey: keys.messages(conversationId),
    queryFn: ({ signal }) => apiFetch<ChatMessage[]>(`/api/v1/conversations/${conversationId}/messages`, { signal }),
    refetchInterval: 20_000,
  });
}

export function useSendMessage(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SendMessageBody) => apiFetch<ChatMessage>(`/api/v1/conversations/${conversationId}/messages`, { method: 'POST', body }),
    onSuccess: (m) => qc.setQueryData<ChatMessage[]>(keys.messages(conversationId), (prev = []) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m])),
  });
}
