import type { VehicleType } from '@tripmate/types';
import { useRouter } from 'expo-router';
import { ArrowUpDown } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { DateTimeChooser, nextQuarterHour } from '@/components/forms/DateTimeChooser';
import { Stepper } from '@/components/forms/Stepper';
import { PlaceField } from '@/components/places/PlaceField';
import { Banner, Button, IconButton, Screen, ScreenHeader, SegmentedControl } from '@/components/ui';
import { useSearch } from '@/features/mobility/api';
import { ApiError } from '@/lib/api/client';
import { useSearchDraft } from '@/lib/store/search-draft';

/** M-S1 — Search composer. */
export default function SearchScreen() {
  const router = useRouter();
  const draft = useSearchDraft();
  const search = useSearch();
  const [when, setWhen] = useState(draft.departAt ?? nextQuarterHour(new Date(), 15));
  const ready = !!draft.origin && !!draft.destination;

  const submit = () => {
    if (!draft.origin || !draft.destination) return;
    draft.set({ departAt: when });
    search.mutate(
      {
        origin: draft.origin,
        destination: draft.destination,
        departAt: when.toISOString(),
        flexibilityMinutes: 30,
        seats: draft.seats,
        vehicleType: draft.vehicleType,
        maxWalkMeters: 800,
      },
      { onSuccess: () => router.push('/search/results') },
    );
  };

  return (
    <Screen scroll>
      <ScreenHeader title="Find a ride" />
      <View style={{ gap: 16, paddingTop: 8 }}>
        <View style={{ gap: 12 }}>
          <PlaceField label="From" value={draft.origin} onChange={(origin) => draft.set({ origin })} placeholder="Where are you starting?" />
          <View style={{ alignItems: 'flex-end', marginVertical: -10 }}>
            <IconButton icon={ArrowUpDown} accessibilityLabel="Swap start and destination" size={40} onPress={draft.swap} />
          </View>
          <PlaceField label="To" value={draft.destination} onChange={(destination) => draft.set({ destination })} placeholder="Where are you going?" dot="destination" />
        </View>
        <DateTimeChooser value={when} onChange={setWhen} />
        <Stepper label="Seats" value={draft.seats} min={1} max={4} onChange={(seats) => draft.set({ seats })} />
        <SegmentedControl<'ANY' | VehicleType>
          accessibilityLabel="Vehicle"
          value={draft.vehicleType ?? 'ANY'}
          onChange={(v) => draft.set({ vehicleType: v === 'ANY' ? null : v })}
          options={[
            { value: 'ANY', label: 'Any' },
            { value: 'CAR', label: 'Car' },
            { value: 'BIKE', label: 'Bike' },
          ]}
        />
        {search.error ? <Banner tone="danger" title={search.error instanceof ApiError ? search.error.message : 'Search failed'} /> : null}
        <Button label="Search rides" fullWidth disabled={!ready} loading={search.isPending} onPress={submit} />
      </View>
    </Screen>
  );
}
