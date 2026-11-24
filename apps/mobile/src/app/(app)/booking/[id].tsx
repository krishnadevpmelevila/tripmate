import type { BookingCancellationReason } from '@tripmate/types';
import { bookingStatusPresentation } from '@tripmate/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MessageCircle, Star } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { RouteMap } from '@/components/map/RouteMap';
import { MemberRow } from '@/components/ride/MemberRow';
import { Timeline } from '@/components/ride/Timeline';
import { Banner, Button, Card, Chip, ErrorState, Screen, ScreenHeader, Sheet, Skeleton, StatusBadge, Text, TextField } from '@/components/ui';
import { useBooking, useCancelBooking, useConfirmBooking, useLatestLocation } from '@/features/mobility/api';
import { fmtDay, fmtMoney, fmtTime, memberName } from '@/features/mobility/format';
import { ApiError } from '@/lib/api/client';
import { useTripLive } from '@/lib/realtime';

const REASONS: { value: BookingCancellationReason; label: string }[] = [
  { value: 'PASSENGER_PLANS_CHANGED', label: 'My plans changed' },
  { value: 'PASSENGER_WITHDREW', label: 'Found another way' },
  { value: 'DRIVER_NO_SHOW', label: 'Driver didn’t come' },
  { value: 'SAFETY_CONCERN', label: 'Safety concern' },
  { value: 'OTHER', label: 'Other' },
];
const CANCELLABLE = ['REQUESTED', 'ACCEPTED', 'CONFIRMED', 'DRIVER_ARRIVED'];
const STATUS_COPY: Record<string, string> = {
  REQUESTED: 'Waiting for the driver to accept.',
  ACCEPTED: 'Accepted — confirm the contribution to keep your seat.',
  CONFIRMED: 'Your seat is confirmed.',
  DRIVER_ARRIVED: 'Your driver is at the pickup point.',
  IN_PROGRESS: 'On the way.',
  COMPLETED: 'Trip completed.',
  EXPIRED: 'This request expired.',
  CANCELLED: 'This booking was cancelled.',
  DISPUTED: 'This booking is under review.',
};

/** M-S5 / M-L1 — Booking detail, and live trip while it's under way. */
export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const booking = useBooking(id);
  const confirm = useConfirmBooking();
  const cancel = useCancelBooking();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState<BookingCancellationReason>('PASSENGER_PLANS_CHANGED');
  const [note, setNote] = useState('');
  const b = booking.data;
  const live = !!b && b.trip.status === 'IN_PROGRESS' && ['CONFIRMED', 'DRIVER_ARRIVED', 'IN_PROGRESS'].includes(b.status);
  useTripLive(b?.trip.id ?? null, live);
  const location = useLatestLocation(b?.trip.id ?? '', live);

  if (booking.isPending) return <Screen><ScreenHeader title="Booking" /><Skeleton height={220} /></Screen>;
  if (booking.isError || !b) {
    return (
      <Screen>
        <ScreenHeader title="Booking" />
        <ErrorState title="Couldn’t load this booking" message={booking.error?.message} action={{ label: 'Try again', onPress: () => void booking.refetch() }} />
      </Screen>
    );
  }
  const error = [confirm.error, cancel.error].find(Boolean);

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16 }}>
        <ScreenHeader title={`${fmtDay(b.pickup.eta)} · ${fmtTime(b.pickup.eta)}`} trailing={<StatusBadge {...bookingStatusPresentation[b.status]} />} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <RouteMap
          height={220}
          routes={[b.trip.polyline]}
          markers={[
            { id: 'p', kind: 'pickup', lat: b.pickup.lat, lng: b.pickup.lng },
            { id: 'd', kind: 'dropoff', lat: b.dropoff.lat, lng: b.dropoff.lng },
            ...(live && location.data ? [{ id: 'driver', kind: 'driver' as const, lat: location.data.lat, lng: location.data.lng, label: 'Driver' }] : []),
          ]}
          accessibilityLabel={live ? 'Map with your driver’s live location' : 'Route map'}
        />
        <View style={{ padding: 16, gap: 18 }}>
          <Banner tone={b.status === 'CANCELLED' || b.status === 'EXPIRED' ? 'warning' : b.status === 'ACCEPTED' || b.status === 'REQUESTED' ? 'info' : 'success'} title={live && b.status === 'CONFIRMED' ? 'Your driver is on the way.' : (STATUS_COPY[b.status] ?? '')} message={b.cancellation?.note ?? undefined} />
          {live && !location.data ? <Text variant="footnote" color="textSecondary">Waiting for the driver’s location…</Text> : null}
          <MemberRow member={b.viewerRole === 'PASSENGER' ? b.trip.driver : b.passenger} size={52} />
          <Text variant="footnote" color="textSecondary">
            {b.trip.vehicle.colour} {b.trip.vehicle.make} {b.trip.vehicle.model} · {b.trip.vehicle.registration}
          </Text>
          <Timeline
            stops={[
              { time: b.pickup.eta, title: 'Pickup', detail: b.pickup.label },
              { time: b.dropoff.eta, title: 'Drop-off', detail: b.dropoff.label },
            ]}
          />
          <Card variant="muted">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text variant="subhead">
                Contribution{b.seats > 1 ? ` · ${b.seats} seats` : ''}
              </Text>
              <Text variant="title3">{fmtMoney(b.contribution)}</Text>
            </View>
          </Card>
          {error ? <Banner tone="danger" title={error instanceof ApiError ? error.message : 'Something went wrong'} /> : null}

          {b.viewerRole === 'PASSENGER' && b.status === 'ACCEPTED' && b.contribution ? (
            <Button label={`Confirm seat · ${fmtMoney(b.contribution)} contribution`} fullWidth loading={confirm.isPending} onPress={() => confirm.mutate(b.id)} />
          ) : null}
          {b.conversationId ? (
            <Button label={`Message ${memberName(b.viewerRole === 'PASSENGER' ? b.trip.driver : b.passenger)}`} icon={MessageCircle} variant="secondary" fullWidth onPress={() => router.push(`/chat/${b.conversationId}`)} />
          ) : null}
          {b.canRate ? <Button label="Rate this trip" icon={Star} variant="secondary" fullWidth onPress={() => router.push(`/rate/${b.id}`)} /> : null}
          {b.viewerRole === 'PASSENGER' && CANCELLABLE.includes(b.status) ? <Button label="Cancel booking" variant="ghost" fullWidth onPress={() => setCancelling(true)} /> : null}
          {b.viewerRole === 'DRIVER' ? <Button label="Back to trip" variant="ghost" fullWidth onPress={() => router.replace(`/drive/${b.trip.id}`)} /> : null}

          <View style={{ gap: 6 }}>
            <Text variant="overline" color="textSecondary">
              History
            </Text>
            {b.events.map((e, i) => (
              <Text key={i} variant="footnote" color="textSecondary">
                {new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {bookingStatusPresentation[e.status].label}
              </Text>
            ))}
          </View>
        </View>
      </ScrollView>

      <Sheet visible={cancelling} onClose={() => setCancelling(false)} title="Cancel this booking?">
        <View style={{ gap: 12 }}>
          <Text variant="callout" color="textSecondary">
            Cancelling close to departure affects your reliability score.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REASONS.filter((r) => r.value !== 'DRIVER_NO_SHOW' || b.status === 'CONFIRMED' || b.status === 'DRIVER_ARRIVED').map((r) => (
              <Chip key={r.value} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />
            ))}
          </View>
          <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={280} />
          <Button
            label="Cancel booking"
            variant="danger"
            fullWidth
            loading={cancel.isPending}
            onPress={() => cancel.mutate({ id: b.id, body: { reason, note: note.trim() || null } }, { onSettled: () => setCancelling(false) })}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
