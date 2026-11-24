import { bookingStatusPresentation } from '@tripmate/ui';
import { useRouter } from 'expo-router';
import { Car, Plus, Route } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Divider, EmptyState, ErrorState, ListRow, Screen, SegmentedControl, Skeleton, StatusBadge, Text } from '@/components/ui';
import { useBookings, useDriverTrips, useOffers } from '@/features/mobility/api';
import { fmtDay, fmtTime, memberName } from '@/features/mobility/format';
import { useMe } from '@/features/me/api';

/** M-T3 — Trips: rides you've booked and rides you drive. */
export default function TripsScreen() {
  const router = useRouter();
  const me = useMe().data!;
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming');
  const bookings = useBookings(when);
  const drives = useDriverTrips(when);
  const offers = useOffers();
  const drives_ = me.rolePreference !== 'PASSENGER';

  return (
    <Screen scroll>
      <Text variant="title1" accessibilityRole="header" style={{ paddingTop: 12, paddingBottom: 14 }}>
        Trips
      </Text>
      <SegmentedControl<'upcoming' | 'past'>
        accessibilityLabel="Which trips"
        value={when}
        onChange={setWhen}
        options={[
          { value: 'upcoming', label: 'Upcoming' },
          { value: 'past', label: 'Past' },
        ]}
      />

      <Text variant="overline" color="textSecondary" style={{ marginTop: 22, marginBottom: 10 }}>
        Rides you’ve booked
      </Text>
      {bookings.isPending ? (
        <Skeleton height={64} />
      ) : bookings.isError ? (
        <ErrorState title="Couldn’t load bookings" message={bookings.error.message} action={{ label: 'Try again', onPress: () => void bookings.refetch() }} />
      ) : bookings.data.length === 0 ? (
        <Card padding={0}>
          <EmptyState icon={Route} title={when === 'upcoming' ? 'No upcoming rides' : 'No past rides'} action={when === 'upcoming' ? { label: 'Find a ride', onPress: () => router.push('/search') } : undefined} />
        </Card>
      ) : (
        <Card padding={0}>
          {bookings.data.map((b, i) => (
            <View key={b.id}>
              {i > 0 ? <Divider inset={16} /> : null}
              <ListRow
                title={`${fmtDay(b.pickup.eta)} · ${fmtTime(b.pickup.eta)}`}
                subtitle={`${b.pickup.label.replace(/^Near /, '')} → ${b.dropoff.label.replace(/^Near /, '')} · ${memberName(b.trip.driver)}`}
                trailing={<StatusBadge {...bookingStatusPresentation[b.status]} />}
                onPress={() => router.push(`/booking/${b.id}`)}
              />
            </View>
          ))}
        </Card>
      )}

      {drives_ ? (
        <>
          <Text variant="overline" color="textSecondary" style={{ marginTop: 26, marginBottom: 10 }}>
            Trips you’re driving
          </Text>
          {drives.isPending ? (
            <Skeleton height={64} />
          ) : drives.data?.length ? (
            <Card padding={0}>
              {drives.data.map((t, i) => (
                <View key={t.id}>
                  {i > 0 ? <Divider inset={16} /> : null}
                  <ListRow
                    title={`${fmtDay(t.departureAt)} · ${fmtTime(t.departureAt)}`}
                    subtitle={`${t.seatsBooked}/${t.seatsTotal} seats booked${t.status === 'CANCELLED' ? ' · cancelled' : t.status === 'COMPLETED' ? ' · completed' : ''}`}
                    trailing={t.pendingRequests ? <StatusBadge label={`${t.pendingRequests} new`} tone="warning" /> : undefined}
                    onPress={() => router.push(`/drive/${t.id}`)}
                  />
                </View>
              ))}
            </Card>
          ) : (
            <Text variant="callout" color="textSecondary">
              {when === 'upcoming' ? 'No trips scheduled.' : 'No past trips.'}
            </Text>
          )}

          {when === 'upcoming' && offers.data?.length ? (
            <>
              <Text variant="overline" color="textSecondary" style={{ marginTop: 26, marginBottom: 10 }}>
                Your published rides
              </Text>
              <Card padding={0}>
                {offers.data.map((o, i) => (
                  <View key={o.id}>
                    {i > 0 ? <Divider inset={64} /> : null}
                    <ListRow
                      icon={Car}
                      title={`${o.origin.label} → ${o.destination.label}`}
                      subtitle={o.isRecurring ? `${o.recurrenceDays.map((d) => d.charAt(0) + d.slice(1).toLowerCase()).join(', ')} at ${o.departureTime}` : `One-off · ${o.departureAt ? fmtDay(o.departureAt) : ''}`}
                      trailing={o.status === 'PAUSED' ? <StatusBadge label="Paused" tone="neutral" /> : undefined}
                      onPress={() => router.push(`/offer/${o.id}`)}
                    />
                  </View>
                ))}
              </Card>
            </>
          ) : null}
          {when === 'upcoming' ? (
            <View style={{ marginTop: 16 }}>
              <Button label="Offer a ride" icon={Plus} variant="secondary" fullWidth onPress={() => router.push('/offer/new')} />
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
