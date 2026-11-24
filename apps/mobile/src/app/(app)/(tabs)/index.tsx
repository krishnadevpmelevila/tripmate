import type { LabelledPoint } from '@tripmate/types';
import { useRouter } from 'expo-router';
import { Briefcase, Car, GraduationCap, Home, Search, Star } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RouteMap } from '@/components/map/RouteMap';
import { Avatar, Banner, Button, Card, Chip, StatusBadge, Text } from '@/components/ui';
import { useBookings, useDriverTrips, useSavedPlaces } from '@/features/mobility/api';
import { fmtDay, fmtTime, memberName } from '@/features/mobility/format';
import { useMe } from '@/features/me/api';
import { useCities } from '@/features/system/api';
import { useVerification } from '@/features/vehicles/api';
import { useSearchDraft } from '@/lib/store/search-draft';
import { bookingStatusPresentation } from '@tripmate/ui';
import { elevation, useTheme } from '@/theme';

const SAVED_ICONS = { HOME: Home, OFFICE: Briefcase, COLLEGE: GraduationCap, OTHER: Star } as const;

/** M-T1 — Home: map-first, with search, saved places and what's next. */
export default function HomeScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const me = useMe().data!;
  const cities = useCities();
  const saved = useSavedPlaces();
  const bookings = useBookings('upcoming');
  const driving = useDriverTrips('upcoming');
  const verification = useVerification();
  const draft = useSearchDraft();
  const city = cities.data?.find((c) => c.slug === me.homeCity?.slug);
  const offersRides = me.rolePreference !== 'PASSENGER';
  const nextBooking = bookings.data?.[0];
  const nextDrive = driving.data?.[0];

  const goTo = (destination: LabelledPoint) => {
    draft.set({ destination });
    router.push('/search');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <RouteMap height={300} center={city?.center} accessibilityLabel={`Map of ${city?.name ?? 'your city'}`} />
      <SafeAreaView edges={['top']} style={styles.overlay} pointerEvents="box-none">
        <View style={[styles.greeting, elevation('md'), { backgroundColor: colors.surfaceRaised, borderRadius: radius.pill }]}>
          <Avatar name={me.profile?.firstName ?? ''} size={32} />
          <Text variant="subhead">Hi, {me.profile?.firstName}</Text>
        </View>
      </SafeAreaView>

      <ScrollView
        style={[styles.sheet, elevation('sheet'), { backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }]}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 32 }}
      >
        <View style={[styles.grabber, { backgroundColor: colors.borderStrong }]} />
        {city && city.bookingMode === 'DISABLED' ? (
          <Banner tone="info" title={`Ride sharing isn’t open in ${city.name} yet`} message="You can explore the app; booking opens soon." />
        ) : null}

        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Where to?"
          onPress={() => router.push('/search')}
          style={({ pressed }) => [styles.search, { backgroundColor: pressed ? colors.border : colors.surfaceMuted, borderRadius: radius.md }]}
        >
          <Search size={20} color={colors.textPrimary} />
          <Text variant="bodyStrong">Where to?</Text>
        </Pressable>

        {saved.data?.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {saved.data.map((p) => (
              <Chip
                key={p.id}
                icon={SAVED_ICONS[p.label]}
                label={p.customName ?? p.label.charAt(0) + p.label.slice(1).toLowerCase()}
                onPress={() => goTo({ label: p.customName ?? `${p.label.charAt(0)}${p.label.slice(1).toLowerCase()} (${p.locality})`, lat: p.lat, lng: p.lng })}
              />
            ))}
          </ScrollView>
        ) : (
          <Button label="Save home and office for one-tap search" variant="ghost" size="sm" onPress={() => router.push('/places')} />
        )}

        {nextBooking ? (
          <View style={{ gap: 8 }}>
            <Text variant="overline" color="textSecondary">
              Your next ride
            </Text>
            <Card onPress={() => router.push(`/booking/${nextBooking.id}`)} accessibilityLabel="Open your next ride">
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="bodyStrong">
                    {fmtDay(nextBooking.pickup.eta)} · {fmtTime(nextBooking.pickup.eta)}
                  </Text>
                  <StatusBadge {...bookingStatusPresentation[nextBooking.status]} />
                </View>
                <Text variant="footnote" color="textSecondary" numberOfLines={1}>
                  With {memberName(nextBooking.trip.driver)} · {nextBooking.trip.vehicle.make} {nextBooking.trip.vehicle.model}
                </Text>
              </View>
            </Card>
          </View>
        ) : null}

        {offersRides ? (
          <View style={{ gap: 8 }}>
            <Text variant="overline" color="textSecondary">
              Driving
            </Text>
            {nextDrive ? (
              <Card onPress={() => router.push(`/drive/${nextDrive.id}`)} accessibilityLabel="Open your next trip">
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ gap: 2 }}>
                    <Text variant="bodyStrong">
                      {fmtDay(nextDrive.departureAt)} · {fmtTime(nextDrive.departureAt)}
                    </Text>
                    <Text variant="footnote" color="textSecondary">
                      {nextDrive.seatsBooked}/{nextDrive.seatsTotal} seats booked
                    </Text>
                  </View>
                  {nextDrive.pendingRequests ? <StatusBadge label={`${nextDrive.pendingRequests} request${nextDrive.pendingRequests === 1 ? '' : 's'}`} tone="warning" /> : null}
                </View>
              </Card>
            ) : null}
            {verification.data?.canOfferRides ? (
              <Button label="Offer a ride" icon={Car} variant="accent" fullWidth onPress={() => router.push('/offer/new')} />
            ) : (
              <Button label="Get verified to offer rides" variant="secondary" fullWidth onPress={() => router.push('/verification')} />
            )}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 16, paddingTop: 8 },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 6, paddingLeft: 6, paddingRight: 14 },
  sheet: { flex: 1, marginTop: -20 },
  grabber: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: -6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 54, paddingHorizontal: 16 },
});
