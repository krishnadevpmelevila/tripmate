import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { RouteMap } from '@/components/map/RouteMap';
import { Banner, Button, Card, Dialog, Divider, ErrorState, ListRow, Screen, ScreenHeader, Skeleton, StatusBadge, Text } from '@/components/ui';
import { useOffer, useOfferStatus } from '@/features/mobility/api';
import { fmtDay, fmtDuration, fmtKm, fmtMoney, fmtTime } from '@/features/mobility/format';
import { ApiError } from '@/lib/api/client';

/** M-D6 — Manage a published ride. */
export default function OfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const offer = useOffer(id);
  const status = useOfferStatus(id);
  const [ending, setEnding] = useState(false);
  const o = offer.data;

  if (offer.isPending) return <Screen><ScreenHeader title="Ride" /><Skeleton height={200} /></Screen>;
  if (offer.isError || !o) {
    return <Screen><ScreenHeader title="Ride" /><ErrorState title="Couldn’t load this ride" message={offer.error?.message} action={{ label: 'Try again', onPress: () => void offer.refetch() }} /></Screen>;
  }
  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16 }}>
        <ScreenHeader title="Your ride" trailing={o.status !== 'ACTIVE' ? <StatusBadge label={o.status === 'PAUSED' ? 'Paused' : 'Ended'} tone="neutral" /> : undefined} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <RouteMap height={180} routes={[o.route.polyline]} markers={[{ id: 'o', kind: 'origin', ...o.origin }, { id: 'd', kind: 'destination', ...o.destination }]} />
        <View style={{ padding: 16, gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text variant="title3">
              {o.origin.label} → {o.destination.label}
            </Text>
            <Text variant="footnote" color="textSecondary">
              {o.isRecurring ? `${o.recurrenceDays.map((d) => d.charAt(0) + d.slice(1).toLowerCase()).join(', ')} at ${o.departureTime}` : o.departureAt ? `${fmtDay(o.departureAt)} at ${fmtTime(o.departureAt)}` : ''}
              {` · ${fmtKm(o.route.distanceMeters)}, ${fmtDuration(o.route.durationSeconds)}`}
            </Text>
            <Text variant="footnote" color="textSecondary">
              {o.seatsOffered} seat{o.seatsOffered === 1 ? '' : 's'} · {o.contributionPerSeat?.amount ? `${fmtMoney(o.contributionPerSeat)} per seat` : 'Free for passengers'} · {o.vehicle.make} {o.vehicle.model}
            </Text>
          </View>
          <Text variant="overline" color="textSecondary">
            Upcoming trips
          </Text>
          {o.upcomingTrips.length === 0 ? (
            <Text variant="callout" color="textSecondary">
              No upcoming trips.
            </Text>
          ) : (
            <Card padding={0}>
              {o.upcomingTrips.map((t, i) => (
                <View key={t.id}>
                  {i > 0 ? <Divider inset={16} /> : null}
                  <ListRow
                    title={`${fmtDay(t.departureAt)} · ${fmtTime(t.departureAt)}`}
                    subtitle={`${t.seatsBooked}/${t.seatsTotal} seats booked`}
                    trailing={t.pendingRequests ? <StatusBadge label={`${t.pendingRequests} new`} tone="warning" /> : undefined}
                    onPress={() => router.push(`/drive/${t.id}`)}
                  />
                </View>
              ))}
            </Card>
          )}
          {status.error ? <Banner tone="danger" title={status.error instanceof ApiError ? status.error.message : 'Couldn’t update'} /> : null}
          {o.status === 'ACTIVE' ? (
            <Button label="Pause ride" variant="secondary" fullWidth loading={status.isPending && status.variables === 'pause'} onPress={() => status.mutate('pause')} />
          ) : o.status === 'PAUSED' ? (
            <Button label="Resume ride" fullWidth loading={status.isPending && status.variables === 'resume'} onPress={() => status.mutate('resume')} />
          ) : null}
          {o.status !== 'ENDED' ? <Button label="End ride" variant="ghost" fullWidth onPress={() => setEnding(true)} /> : null}
          <Text variant="footnote" color="textSecondary">
            Pausing or ending withdraws upcoming trips nobody has booked. Booked trips stay until you cancel them, so passengers are always told.
          </Text>
        </View>
      </ScrollView>
      <Dialog
        visible={ending}
        title="End this ride?"
        message="No new trips will be created. Trips with passengers stay on your list until you cancel them."
        confirmLabel="End ride"
        destructive
        loading={status.isPending}
        onCancel={() => setEnding(false)}
        onConfirm={() => status.mutate('end', { onSettled: () => setEnding(false) })}
      />
    </Screen>
  );
}
