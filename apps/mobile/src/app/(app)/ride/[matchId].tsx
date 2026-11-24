import { useLocalSearchParams, useRouter } from 'expo-router';
import { Car, Bike } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Stepper } from '@/components/forms/Stepper';
import { RouteMap } from '@/components/map/RouteMap';
import { MemberRow } from '@/components/ride/MemberRow';
import { Timeline } from '@/components/ride/Timeline';
import { Banner, Button, Card, Chip, EmptyState, Screen, ScreenHeader, StatusBadge, Text, TextField } from '@/components/ui';
import { useRequestSeat, useSearchStore } from '@/features/mobility/api';
import { fmtMoney, fmtWalk } from '@/features/mobility/format';
import { ApiError } from '@/lib/api/client';
import { useTheme } from '@/theme';

/** M-S3 — Ride detail with the seat request. */
export default function RideDetailScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { query, result } = useSearchStore();
  const match = result?.results.find((r) => r.matchId === matchId);
  const request = useRequestSeat();
  const [seats, setSeats] = useState(query?.seats ?? 1);
  const [message, setMessage] = useState('');

  if (!match || !query) {
    return (
      <Screen>
        <ScreenHeader title="Ride" />
        <EmptyState title="This ride isn’t available" message="Search again to see current rides." action={{ label: 'Search', onPress: () => router.replace('/search') }} />
      </Screen>
    );
  }
  const VehicleIcon = match.vehicle.type === 'BIKE' ? Bike : Car;
  const prefs = [
    match.preferences.ac && 'AC',
    match.preferences.noSmoking && 'No smoking',
    match.preferences.music && 'Music',
    match.preferences.sameGenderOnly && 'Same gender only',
  ].filter(Boolean) as string[];

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16 }}>
        <ScreenHeader title="Ride details" trailing={<StatusBadge label={`${match.score}% match`} tone="brand" />} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <RouteMap
          height={220}
          routes={[match.route.polyline]}
          markers={[
            { id: 'o', kind: 'origin', lat: match.route.origin.lat, lng: match.route.origin.lng },
            { id: 'p', kind: 'pickup', lat: match.pickup.lat, lng: match.pickup.lng },
            { id: 'd', kind: 'dropoff', lat: match.dropoff.lat, lng: match.dropoff.lng },
          ]}
          walks={[
            { from: query.origin, to: match.pickup },
            { from: match.dropoff, to: query.destination },
          ]}
        />
        <View style={{ padding: 16, gap: 18 }}>
          <MemberRow member={match.driver} size={52} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <VehicleIcon size={16} color={colors.textSecondary} />
            <Text variant="footnote" color="textSecondary">
              {match.vehicle.colour} {match.vehicle.make} {match.vehicle.model} · {match.vehicle.registration}
            </Text>
          </View>
          {prefs.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {prefs.map((p) => (
                <Chip key={p} label={p} />
              ))}
            </View>
          ) : null}
          <Timeline
            stops={[
              { time: match.pickup.eta, title: 'Pickup', detail: `Near ${query.origin.label}`, walk: fmtWalk(match.pickup.walkMeters) },
              { time: match.dropoff.eta, title: 'Drop-off', detail: `Near ${query.destination.label}`, walk: fmtWalk(match.dropoff.walkMeters, 'destination') },
            ]}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {match.reasons.map((r) => (
              <Chip key={r} label={r} tone="brand" />
            ))}
          </View>
          <Card variant="muted">
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="subhead">{match.contribution ? 'Suggested contribution' : 'Contribution'}</Text>
                <Text variant="title3">{fmtMoney(match.contribution)}</Text>
              </View>
              <Text variant="footnote" color="textSecondary">
                {match.contribution
                  ? 'Your share of running costs for the distance you travel, within your city’s cost-sharing limit. You’ll confirm it before the seat is yours.'
                  : 'This driver isn’t asking for a contribution.'}
              </Text>
            </View>
          </Card>
          {match.seatsAvailable > 1 ? <Stepper label="Seats" value={seats} min={1} max={Math.min(4, match.seatsAvailable)} onChange={setSeats} /> : null}
          <TextField label="Message to driver (optional)" value={message} onChangeText={setMessage} maxLength={280} placeholder="e.g. I’ll wait at the bus stop" />
          {request.error ? <Banner tone="danger" title={request.error instanceof ApiError ? request.error.message : 'Request failed'} /> : null}
          <Button
            label="Request seat"
            fullWidth
            loading={request.isPending}
            onPress={() => request.mutate({ matchId: match.matchId, seats, message: message.trim() || null }, { onSuccess: (b) => router.replace(`/booking/${b.id}`) })}
          />
          <Text variant="caption" color="textSecondary" align="center">
            The driver will accept or decline. Your phone number is never shared.
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
