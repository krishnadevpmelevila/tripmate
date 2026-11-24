import type { SavedLocationLabel } from '@tripmate/types';
import { Briefcase, GraduationCap, Home, Plus, Star, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { PlacePicker } from '@/components/places/PlacePicker';
import { Banner, Button, Card, Chip, Divider, EmptyState, ErrorState, IconButton, ListRow, Screen, ScreenHeader, Skeleton, Text } from '@/components/ui';
import { useRemovePlace, useSavePlace, useSavedPlaces } from '@/features/mobility/api';
import { ApiError } from '@/lib/api/client';

const ICONS = { HOME: Home, OFFICE: Briefcase, COLLEGE: GraduationCap, OTHER: Star } as const;
const LABELS: { value: SavedLocationLabel; label: string }[] = [
  { value: 'HOME', label: 'Home' },
  { value: 'OFFICE', label: 'Office' },
  { value: 'COLLEGE', label: 'College' },
  { value: 'OTHER', label: 'Other' },
];

/** M-P2 — Saved places. Only you can see these; others only ever see the area name. */
export default function PlacesScreen() {
  const places = useSavedPlaces();
  const save = useSavePlace();
  const remove = useRemovePlace();
  const [label, setLabel] = useState<SavedLocationLabel>('HOME');
  const [picking, setPicking] = useState(false);
  const taken = new Set(places.data?.filter((p) => p.label !== 'OTHER').map((p) => p.label));

  return (
    <Screen scroll>
      <ScreenHeader title="Saved places" />
      <Text variant="callout" color="textSecondary" style={{ marginBottom: 16 }}>
        Save the places you travel between for one-tap search. Your exact address is encrypted and never shown to other members.
      </Text>
      {places.isPending ? (
        <Skeleton height={60} />
      ) : places.isError ? (
        <ErrorState title="Couldn’t load places" message={places.error.message} action={{ label: 'Try again', onPress: () => void places.refetch() }} />
      ) : places.data.length === 0 ? (
        <Card padding={0}>
          <EmptyState icon={Home} title="No saved places" message="Add home and office to search in one tap." />
        </Card>
      ) : (
        <Card padding={0}>
          {places.data.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Divider inset={64} /> : null}
              <ListRow
                icon={ICONS[p.label]}
                title={p.customName ?? p.label.charAt(0) + p.label.slice(1).toLowerCase()}
                subtitle={p.address ?? p.locality}
                trailing={<IconButton icon={Trash2} variant="ghost" size={40} accessibilityLabel={`Remove ${p.customName ?? p.label}`} onPress={() => remove.mutate(p.id)} />}
              />
            </View>
          ))}
        </Card>
      )}
      <View style={{ gap: 10, marginTop: 20 }}>
        <Text variant="subhead">Add a place</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {LABELS.map((l) => (
            <Chip key={l.value} label={l.label} selected={label === l.value} onPress={() => setLabel(l.value)} />
          ))}
        </View>
        {save.error ? <Banner tone="danger" title={save.error instanceof ApiError ? save.error.message : 'Couldn’t save'} /> : null}
        <Button label={taken.has(label) ? `Replace not supported — remove your ${label.toLowerCase()} first` : 'Choose location'} icon={Plus} variant="secondary" fullWidth disabled={taken.has(label)} onPress={() => setPicking(true)} />
      </View>
      <PlacePicker
        visible={picking}
        title="Choose a place"
        showSaved={false}
        onClose={() => setPicking(false)}
        onSelect={(p) => {
          setPicking(false);
          save.mutate({
            body: {
              label,
              customName: label === 'OTHER' ? p.label.slice(0, 60) : null,
              address: p.address && p.address.length >= 3 ? p.address : null,
              locality: (p.locality && p.locality.length >= 2 ? p.locality : p.label).slice(0, 80),
              lat: p.lat,
              lng: p.lng,
            },
          });
        }}
      />
    </Screen>
  );
}
