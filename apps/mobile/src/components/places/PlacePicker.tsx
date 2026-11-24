import type { LabelledPoint } from '@tripmate/types';
import { randomUUID } from 'expo-crypto';
import { ArrowLeft, Briefcase, GraduationCap, Home, LocateFixed, MapPin, Search, Star } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LocationPrimer } from '@/components/location/LocationPrimer';
import { Banner, Divider, IconButton, ListRow, Text, TextField } from '@/components/ui';
import { fetchPlace, reverseGeocode, usePlaceSearch, useSavedPlaces } from '@/features/mobility/api';
import { ApiError } from '@/lib/api/client';
import { locationPermission, requestCurrentPosition, useLocationPrimer } from '@/lib/location';
import { useTheme } from '@/theme';

const SAVED_ICONS = { HOME: Home, OFFICE: Briefcase, COLLEGE: GraduationCap, OTHER: Star } as const;

export interface PlacePickerProps {
  visible: boolean;
  title: string;
  onSelect: (p: LabelledPoint & { locality?: string; address?: string }) => void;
  onClose: () => void;
  allowCurrentLocation?: boolean;
  showSaved?: boolean;
}

/** Full-screen place search: saved places, current location, and Maps autocomplete (via our API). */
export function PlacePicker({ visible, title, onSelect, onClose, allowCurrentLocation = true, showSaved = true }: PlacePickerProps) {
  const { colors } = useTheme();
  const [q, setQ] = useState('');
  // One session token per picker opening keeps autocomplete billing per session.
  const sessionToken = useMemo(() => (visible ? randomUUID() : ''), [visible]);
  const results = usePlaceSearch(q, sessionToken);
  const saved = useSavedPlaces();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [primer, setPrimer] = useState(false);
  const { primed, setPrimed } = useLocationPrimer();

  const choose = async (placeId: string) => {
    setBusy(true);
    setError(undefined);
    try {
      const p = await fetchPlace(placeId, sessionToken);
      onSelect({ label: p.name, lat: p.lat, lng: p.lng, locality: p.locality, address: p.address });
      setQ('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Couldn’t load that place');
    } finally {
      setBusy(false);
    }
  };

  const pickCurrentLocation = async () => {
    if (!primed && (await locationPermission()) === 'undetermined') {
      setPrimer(true);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      const pos = await requestCurrentPosition();
      if (pos) {
        // The label is what passengers and drivers see; a lookup failure still gives a usable point.
        const named = await reverseGeocode(pos).catch(() => null);
        onSelect({ label: named?.label ?? 'Pinned location', ...pos });
      }
      else setError('Location is off. You can still search for a place.');
    } catch {
      setError('Couldn’t get your location. Search for a place instead.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingTop: 4 }}>
          <IconButton icon={ArrowLeft} variant="ghost" accessibilityLabel="Close" onPress={onClose} />
          <Text variant="title3" accessibilityRole="header">
            {title}
          </Text>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 32 }}>
          <TextField label="Search" icon={Search} value={q} onChangeText={setQ} placeholder="Area, landmark or address" autoFocus autoCorrect={false} returnKeyType="search" />
          {error ? <Banner tone="warning" title={error} /> : null}
          {busy ? <ActivityIndicator color={colors.textSecondary} /> : null}

          {q.trim().length < 2 ? (
            <View>
              {allowCurrentLocation ? <ListRow icon={LocateFixed} title="Use my current location" onPress={() => void pickCurrentLocation()} /> : null}
              {showSaved
                ? saved.data?.map((s) => (
                    <View key={s.id}>
                      <Divider inset={64} />
                      <ListRow
                        icon={SAVED_ICONS[s.label]}
                        title={s.customName ?? s.label.charAt(0) + s.label.slice(1).toLowerCase()}
                        subtitle={s.locality}
                        onPress={() => onSelect({ label: s.customName ?? `${s.label.charAt(0)}${s.label.slice(1).toLowerCase()} (${s.locality})`, lat: s.lat, lng: s.lng, locality: s.locality })}
                      />
                    </View>
                  ))
                : null}
            </View>
          ) : results.isError ? (
            <Banner tone="danger" title={results.error instanceof ApiError ? results.error.message : 'Search failed'} />
          ) : results.data?.length === 0 ? (
            <Text variant="callout" color="textSecondary">
              No places found. Try a nearby landmark.
            </Text>
          ) : (
            results.data?.map((r, i) => (
              <View key={r.placeId}>
                {i > 0 ? <Divider inset={64} /> : null}
                <ListRow icon={MapPin} title={r.title} subtitle={r.subtitle} onPress={() => void choose(r.placeId)} />
              </View>
            ))
          )}
        </ScrollView>
        <LocationPrimer
          visible={primer}
          reason="Your location lets us start your search from where you are."
          onClose={() => setPrimer(false)}
          onContinue={() => {
            setPrimer(false);
            setPrimed();
            void pickCurrentLocation();
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}
