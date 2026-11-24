import type { TripPassenger } from '@tripmate/types';
import { bookingStatusPresentation } from '@tripmate/ui';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Navigation } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { LocationPrimer } from '@/components/location/LocationPrimer';
import { locationPermission } from '@/lib/location';
import { RouteMap } from '@/components/map/RouteMap';
import { MemberRow } from '@/components/ride/MemberRow';
import { Banner, Button, Card, Chip, Dialog, Divider, ErrorState, Screen, ScreenHeader, Sheet, Skeleton, StatusBadge, Text, TextField } from '@/components/ui';
import { sendLocation, useAcceptBooking, useDriverTrip, useRejectBooking, useTripAction } from '@/features/mobility/api';
import { fmtDay, fmtMoney, fmtTime } from '@/features/mobility/format';
import { ApiError } from '@/lib/api/client';
import { useTripLive } from '@/lib/realtime';
import { useNow } from '@/lib/use-now';

const CANCEL_REASONS = [
  ['DRIVER_UNAVAILABLE', 'I can’t make it'],
  ['VEHICLE_ISSUE', 'Vehicle problem'],
  ['PLANS_CHANGED', 'Plans changed'],
  ['WEATHER_OR_ROAD', 'Weather or road'],
  ['SAFETY_CONCERN', 'Safety concern'],
  ['OTHER', 'Other'],
] as const;

/** M-D7 / M-D8 — Requests, then the trip itself (driver). */
export default function DriveScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const router = useRouter();
  const trip = useDriverTrip(tripId);
  const action = useTripAction(tripId);
  const accept = useAcceptBooking();
  const reject = useRejectBooking();
  const [cancelling, setCancelling] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [reason, setReason] = useState<(typeof CANCEL_REASONS)[number][0]>('DRIVER_UNAVAILABLE');
  const [note, setNote] = useState('');
  const [primer, setPrimer] = useState(false);
  const [sharing, setSharing] = useState(false);
  // Explain first only when the OS hasn't been asked yet; a refusal is handled where sharing starts.
  const beginSharing = async () => ((await locationPermission()) === 'undetermined' ? setPrimer(true) : setSharing(true));
  const [shareError, setShareError] = useState<string>();
  const t = trip.data;
  const now = useNow();
  useTripLive(tripId, !!t);

  // While the trip runs and sharing is on, send the driver's position (foreground only).
  useEffect(() => {
    if (!sharing || t?.status !== 'IN_PROGRESS') return;
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    void (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setShareError('Location permission is off, so passengers can’t see where you are.');
        setSharing(false);
        return;
      }
      if (cancelled) return;
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 15 }, (pos) => {
        void sendLocation(tripId, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy ?? null,
          headingDegrees: pos.coords.heading !== null && pos.coords.heading >= 0 ? pos.coords.heading : null,
          speedMps: pos.coords.speed !== null && pos.coords.speed >= 0 ? pos.coords.speed : null,
          recordedAt: new Date(pos.timestamp).toISOString(),
        }).catch(() => undefined);
      });
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [sharing, t?.status, tripId]);

  if (trip.isPending) return <Screen><ScreenHeader title="Trip" /><Skeleton height={220} /></Screen>;
  if (trip.isError || !t) {
    return <Screen><ScreenHeader title="Trip" /><ErrorState title="Couldn’t load this trip" message={trip.error?.message} action={{ label: 'Try again', onPress: () => void trip.refetch() }} /></Screen>;
  }

  const canStart = t.status === 'SCHEDULED' && new Date(t.departureAt).getTime() - now <= 30 * 60_000;
  const error = [action.error, accept.error, reject.error].find(Boolean);
  const step = (p: TripPassenger) =>
    p.status === 'CONFIRMED' ? ('arrived' as const) : p.status === 'DRIVER_ARRIVED' ? ('picked-up' as const) : p.status === 'IN_PROGRESS' ? ('dropped-off' as const) : null;
  const stepLabel = { arrived: 'I’ve arrived', 'picked-up': 'Picked up', 'dropped-off': 'Dropped off' } as const;

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16 }}>
        <ScreenHeader title={`${fmtDay(t.departureAt)} · ${fmtTime(t.departureAt)}`} trailing={t.status !== 'SCHEDULED' ? <StatusBadge label={t.status === 'IN_PROGRESS' ? 'On the way' : t.status === 'COMPLETED' ? 'Completed' : 'Cancelled'} tone={t.status === 'IN_PROGRESS' ? 'brand' : 'neutral'} /> : undefined} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <RouteMap
          height={200}
          routes={[t.polyline]}
          markers={[
            { id: 'o', kind: 'origin', ...t.origin },
            { id: 'd', kind: 'destination', ...t.destination },
            ...t.passengers.filter((p) => ['CONFIRMED', 'DRIVER_ARRIVED'].includes(p.status)).map((p) => ({ id: p.bookingId, kind: 'pickup' as const, lat: p.pickup.lat, lng: p.pickup.lng })),
          ]}
        />
        <View style={{ padding: 16, gap: 18 }}>
          <Text variant="footnote" color="textSecondary">
            {t.origin.label} → {t.destination.label} · {t.seatsBooked}/{t.seatsTotal} seats booked
          </Text>
          {error ? <Banner tone="danger" title={error instanceof ApiError ? error.message : 'Something went wrong'} /> : null}

          {t.requests.length ? (
            <View style={{ gap: 10 }}>
              <Text variant="overline" color="textSecondary">
                Requests
              </Text>
              {t.requests.map((r) => (
                <Card key={r.bookingId}>
                  <View style={{ gap: 10 }}>
                    <MemberRow member={r.passenger} />
                    <Text variant="footnote" color="textSecondary">
                      Pickup {fmtTime(r.pickup.eta)} · {r.seats} seat{r.seats === 1 ? '' : 's'} · {fmtMoney(r.contribution)}
                    </Text>
                    {r.messageToDriver ? <Text variant="callout">“{r.messageToDriver}”</Text> : null}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Button label="Accept" size="md" fullWidth loading={accept.isPending && accept.variables === r.bookingId} onPress={() => accept.mutate(r.bookingId)} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button label="Decline" size="md" variant="secondary" fullWidth loading={reject.isPending && reject.variables === r.bookingId} onPress={() => reject.mutate(r.bookingId)} />
                      </View>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          ) : null}

          <View style={{ gap: 10 }}>
            <Text variant="overline" color="textSecondary">
              Passengers
            </Text>
            {t.passengers.length === 0 ? (
              <Text variant="callout" color="textSecondary">
                No passengers yet.
              </Text>
            ) : (
              <Card padding={0}>
                {t.passengers.map((p, i) => {
                  const next = t.status === 'IN_PROGRESS' ? step(p) : null;
                  return (
                    <View key={p.bookingId}>
                      {i > 0 ? <Divider inset={16} /> : null}
                      <View style={{ padding: 14, gap: 10 }}>
                        <MemberRow member={p.passenger} detail={`Pickup ${fmtTime(p.pickup.eta)} · ${fmtMoney(p.contribution)}`} trailing={<StatusBadge {...bookingStatusPresentation[p.status]} />} />
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {next ? <Button label={stepLabel[next]} size="sm" loading={action.isPending} onPress={() => action.mutate({ kind: 'step', bookingId: p.bookingId, step: next })} /> : null}
                          <Button label="Message" size="sm" variant="secondary" onPress={() => router.push(`/booking/${p.bookingId}`)} />
                        </View>
                      </View>
                    </View>
                  );
                })}
              </Card>
            )}
          </View>

          {t.status === 'SCHEDULED' ? (
            <>
              <Button label="Start trip" fullWidth disabled={!canStart} loading={action.isPending} onPress={() => action.mutate({ kind: 'start' }, { onSuccess: () => void beginSharing() })} />
              {!canStart ? (
                <Text variant="footnote" color="textSecondary" align="center">
                  You can start 30 minutes before departure.
                </Text>
              ) : null}
              <Button label="Cancel trip" variant="ghost" fullWidth onPress={() => setCancelling(true)} />
            </>
          ) : null}

          {t.status === 'IN_PROGRESS' ? (
            <>
              {sharing ? (
                <Banner tone="success" title="Sharing your live location" message="Only your passengers can see it, and only during this trip. Keep TripMate open while you drive." />
              ) : (
                <Button label="Share live location" icon={Navigation} variant="secondary" fullWidth onPress={() => void beginSharing()} />
              )}
              {shareError ? <Banner tone="warning" title={shareError} /> : null}
              <Button label="Complete trip" fullWidth loading={action.isPending} onPress={() => setCompleting(true)} />
            </>
          ) : null}
        </View>
      </ScrollView>

      <Dialog
        visible={completing}
        title="Complete this trip?"
        message={
          t?.passengers.some((p) => ['CONFIRMED', 'DRIVER_ARRIVED', 'IN_PROGRESS'].includes(p.status))
            ? 'Some passengers aren’t marked as dropped off yet. Completing ends live location for everyone and can’t be undone.'
            : 'This ends live location sharing and can’t be undone.'
        }
        confirmLabel="Complete trip"
        loading={action.isPending}
        onConfirm={() => action.mutate({ kind: 'complete' }, { onSettled: () => setCompleting(false) })}
        onCancel={() => setCompleting(false)}
      />

      <LocationPrimer
        visible={primer}
        reason="Passengers on this trip can see where you are until you complete it."
        onClose={() => setPrimer(false)}
        onContinue={() => {
          setPrimer(false);
          setShareError(undefined);
          setSharing(true);
        }}
      />
      <Sheet visible={cancelling} onClose={() => setCancelling(false)} title="Cancel this trip?">
        <View style={{ gap: 12 }}>
          <Text variant="callout" color="textSecondary">
            {t.passengers.length + t.requests.length
              ? `${t.passengers.length + t.requests.length} passenger${t.passengers.length + t.requests.length === 1 ? '' : 's'} will be told straight away. Late cancellations lower your reliability score.`
              : 'Nobody has booked this trip yet.'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CANCEL_REASONS.map(([v, label]) => (
              <Chip key={v} label={label} selected={reason === v} onPress={() => setReason(v)} />
            ))}
          </View>
          <TextField label="Note for passengers (optional)" value={note} onChangeText={setNote} maxLength={280} />
          <Button
            label="Cancel trip"
            variant="danger"
            fullWidth
            loading={action.isPending}
            onPress={() => action.mutate({ kind: 'cancel', body: { reason, note: note.trim() || null } }, { onSettled: () => setCancelling(false) })}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
