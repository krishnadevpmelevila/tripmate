import { maxContributionPerSeat } from '@tripmate/shared';
import type { DayOfWeek, LabelledPoint } from '@tripmate/types';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { DateTimeChooser, nextQuarterHour } from '@/components/forms/DateTimeChooser';
import { Stepper } from '@/components/forms/Stepper';
import { RouteMap } from '@/components/map/RouteMap';
import { PlaceField } from '@/components/places/PlaceField';
import { Banner, Button, Card, Chip, Screen, ScreenHeader, SegmentedControl, Skeleton, Text } from '@/components/ui';
import { useCreateOffer, useRoutePreview } from '@/features/mobility/api';
import { fmtDuration, fmtKm } from '@/features/mobility/format';
import { useMe } from '@/features/me/api';
import { useCities } from '@/features/system/api';
import { useVerification } from '@/features/vehicles/api';
import { ApiError } from '@/lib/api/client';
import { useNow } from '@/lib/use-now';
import { useTheme } from '@/theme';

const DAYS: DayOfWeek[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const STEPS = ['Route', 'When', 'Seats', 'Contribution'] as const;

/** M-D1…D5 — Offer a ride. */
export default function NewOfferScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const me = useMe().data!;
  const city = useCities().data?.find((c) => c.slug === me.homeCity?.slug);
  const verification = useVerification();
  const vehicles = (verification.data?.vehicles ?? []).filter((v) => v.status === 'APPROVED').map((v) => v.vehicle);
  const create = useCreateOffer();
  const now = useNow();

  const [step, setStep] = useState(0);
  const [origin, setOrigin] = useState<LabelledPoint | null>(null);
  const [destination, setDestination] = useState<LabelledPoint | null>(null);
  const preview = useRoutePreview(origin, destination);
  const [routeIndex, setRouteIndex] = useState(0);
  const [repeat, setRepeat] = useState(true);
  const [when, setWhen] = useState(nextQuarterHour(new Date(), 60));
  const [days, setDays] = useState<DayOfWeek[]>(['MON', 'TUE', 'WED', 'THU', 'FRI']);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const vehicle = vehicles.find((v) => v.id === (vehicleId ?? vehicles[0]?.id));
  const [seats, setSeats] = useState(Math.min(3, vehicle?.seatCapacity ?? 1));
  const [pickupRadius, setPickupRadius] = useState(800);
  const [detour, setDetour] = useState(10);
  const [prefs, setPrefs] = useState({ ac: true, noSmoking: true, music: false, sameGenderOnly: false });
  const [autoAccept, setAutoAccept] = useState(false);
  const [contribution, setContribution] = useState(0);

  const route = preview.data?.routes[routeIndex];
  const perKm = vehicle?.type === 'BIKE' ? city?.costSharing?.maxPerKmBike : city?.costSharing?.maxPerKmCar;
  const cap =
    route && perKm && city?.costSharing
      ? maxContributionPerSeat({ maxPerKm: perKm, routeMeters: route.distanceMeters, seatsOffered: seats, roundTo: city.costSharing.roundTo })
      : 0;

  const canNext = [!!route, repeat ? days.length > 0 : when.getTime() > now + 10 * 60_000, !!vehicle, true][step];

  const publish = () => {
    if (!origin || !destination || !vehicle) return;
    const hhmm = `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
    const today = new Date();
    const startDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    create.mutate(
      {
        vehicleId: vehicle.id,
        origin,
        destination,
        routeIndex,
        schedule: repeat ? { type: 'RECURRING', days, departureTime: hhmm, startDate } : { type: 'ONE_OFF', departureAt: when.toISOString() },
        departureWindowMinutes: 10,
        seatsOffered: seats,
        pickupRadiusMeters: pickupRadius,
        maxDetourMinutes: detour,
        contributionPerSeat: contribution > 0 ? Math.min(contribution, cap) : null,
        preferences: prefs,
        autoAccept,
      },
      { onSuccess: (o) => router.replace(`/offer/${o.id}`) },
    );
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16 }}>
        <ScreenHeader title="Offer a ride" />
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }} accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
          {STEPS.map((s, i) => (
            <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.primary : colors.border }} />
          ))}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {step === 0 ? (
          <>
            <PlaceField label="Starting from" value={origin} onChange={setOrigin} />
            <PlaceField label="Going to" value={destination} onChange={setDestination} dot="destination" />
            {preview.isFetching ? <Skeleton height={180} /> : null}
            {preview.error ? <Banner tone="danger" title={preview.error instanceof ApiError ? preview.error.message : 'Couldn’t find a route'} /> : null}
            {preview.data && route ? (
              <>
                <View style={{ borderRadius: radius.md, overflow: 'hidden' }}>
                  <RouteMap
                    height={190}
                    routes={[route.polyline, ...preview.data.routes.filter((r) => r.index !== routeIndex).map((r) => r.polyline)]}
                    markers={[
                      { id: 'o', kind: 'origin', lat: origin!.lat, lng: origin!.lng },
                      { id: 'd', kind: 'destination', lat: destination!.lat, lng: destination!.lng },
                    ]}
                  />
                </View>
                {preview.data.routes.map((r) => (
                  <Pressable
                    key={r.index}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: r.index === routeIndex }}
                    onPress={() => setRouteIndex(r.index)}
                    style={{ borderWidth: r.index === routeIndex ? 2 : 1, borderColor: r.index === routeIndex ? colors.primary : colors.border, borderRadius: radius.md, padding: 12 }}
                  >
                    <Text variant="bodyStrong">{r.summary || `Route ${r.index + 1}`}</Text>
                    <Text variant="footnote" color="textSecondary">
                      {fmtKm(r.distanceMeters)} · about {fmtDuration(r.durationSeconds)}
                    </Text>
                  </Pressable>
                ))}
                {preview.data.approximate ? <Banner tone="info" title="Development routing" message="This is a straight-line estimate; real routes need a Maps key." /> : null}
              </>
            ) : null}
          </>
        ) : null}

        {step === 1 ? (
          <>
            <SegmentedControl<'repeat' | 'once'>
              accessibilityLabel="How often"
              value={repeat ? 'repeat' : 'once'}
              onChange={(v) => setRepeat(v === 'repeat')}
              options={[
                { value: 'repeat', label: 'Every week' },
                { value: 'once', label: 'Just once' },
              ]}
            />
            {repeat ? (
              <>
                <Text variant="subhead">Days</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {DAYS.map((d) => (
                    <Chip key={d} label={d.charAt(0) + d.slice(1).toLowerCase()} selected={days.includes(d)} onPress={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])} />
                  ))}
                </View>
                <Stepper
                  label="Leaving at"
                  value={when.getHours() * 60 + when.getMinutes()}
                  min={0}
                  max={23 * 60 + 45}
                  step={15}
                  format={(m) => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                  onChange={(m) => {
                    const n = new Date(when);
                    n.setHours(Math.floor(m / 60), m % 60, 0, 0);
                    setWhen(n);
                  }}
                />
                <Text variant="footnote" color="textSecondary">
                  Trips are created two weeks ahead. Pause or end the ride any time.
                </Text>
              </>
            ) : (
              <DateTimeChooser value={when} onChange={setWhen} days={14} />
            )}
          </>
        ) : null}

        {step === 2 ? (
          <>
            {vehicles.length > 1 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {vehicles.map((v) => (
                  <Chip key={v.id} label={`${v.make} ${v.model}`} selected={v.id === vehicle?.id} onPress={() => setVehicleId(v.id)} />
                ))}
              </View>
            ) : vehicle ? (
              <Text variant="body">
                {vehicle.colour} {vehicle.make} {vehicle.model} · {vehicle.registrationNumber}
              </Text>
            ) : (
              <Banner tone="warning" title="No verified vehicle" message="Add a vehicle and its documents first." />
            )}
            {vehicle && vehicle.type === 'CAR' ? <Stepper label="Seats to offer" value={seats} min={1} max={vehicle.seatCapacity} onChange={setSeats} /> : null}
            <Stepper label="Pick up within" value={pickupRadius} min={200} max={2000} step={100} format={(m) => `${m} m`} onChange={setPickupRadius} />
            <Stepper label="Extra driving allowed" value={detour} min={0} max={20} step={5} format={(m) => `${m} min`} onChange={setDetour} />
            <Text variant="subhead">Preferences</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(
                [
                  ['ac', 'AC'],
                  ['noSmoking', 'No smoking'],
                  ['music', 'Music'],
                  ['sameGenderOnly', 'Same gender only'],
                ] as const
              ).map(([k, label]) => (
                <Chip key={k} label={label} selected={prefs[k]} onPress={() => setPrefs({ ...prefs, [k]: !prefs[k] })} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text variant="body">Accept requests automatically</Text>
                <Text variant="footnote" color="textSecondary">
                  Otherwise you approve each request.
                </Text>
              </View>
              <Switch accessibilityLabel="Accept requests automatically" value={autoAccept} onValueChange={setAutoAccept} trackColor={{ true: colors.primary, false: colors.borderStrong }} />
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            {city?.costSharing && cap > 0 ? (
              <>
                <Text variant="callout" color="textSecondary">
                  Passengers can share your running costs. In {city.name} the most you can ask for this route is ₹{cap} per seat; each passenger pays for the part they ride.
                </Text>
                <Stepper label="Per seat, full route" value={Math.min(contribution, cap)} min={0} max={cap} step={city.costSharing.roundTo} format={(v) => (v ? `₹${v}` : 'Free')} onChange={setContribution} />
              </>
            ) : (
              <Card variant="muted">
                <Text variant="callout" color="textSecondary">
                  Cost sharing isn’t enabled in {city?.name ?? 'your city'} yet, so this ride is free for passengers.
                </Text>
              </Card>
            )}
            <Card>
              <View style={{ gap: 6 }}>
                <Text variant="overline" color="textSecondary">
                  Summary
                </Text>
                <Text variant="bodyStrong">
                  {origin?.label} → {destination?.label}
                </Text>
                <Text variant="footnote" color="textSecondary">
                  {repeat
                    ? `${days.map((d) => d.charAt(0) + d.slice(1).toLowerCase()).join(', ')} at ${when.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
                    : when.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                  {` · ${seats} seat${seats === 1 ? '' : 's'}`}
                </Text>
              </View>
            </Card>
            {create.error ? <Banner tone="danger" title={create.error instanceof ApiError ? create.error.message : 'Couldn’t publish'} /> : null}
          </>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          {step > 0 ? <Button label="Back" variant="secondary" onPress={() => setStep(step - 1)} /> : null}
          <View style={{ flex: 1 }}>
            {step < STEPS.length - 1 ? (
              <Button label="Continue" fullWidth disabled={!canNext} onPress={() => setStep(step + 1)} />
            ) : (
              <Button label="Publish ride" fullWidth loading={create.isPending} onPress={publish} />
            )}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
