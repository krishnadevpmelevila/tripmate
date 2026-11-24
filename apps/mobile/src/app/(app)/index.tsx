import { verificationStatusPresentation } from '@tripmate/ui';
import { useRouter } from 'expo-router';
import { Car, ChevronRight, HeartHandshake, Settings, ShieldCheck, UserRound } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Logo } from '@/components/brand/Logo';
import { Avatar, Banner, Card, Divider, ListRow, Screen, Skeleton, StatusBadge, Text } from '@/components/ui';
import { useMe } from '@/features/me/api';
import { useVehicles, useVerification } from '@/features/vehicles/api';
import { nextStepPresentation } from '@/features/vehicles/labels';
import { useTheme } from '@/theme';

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="title3">{value}</Text>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
    </View>
  );
}

/** Account home (M-T5) — the signed-in landing screen until ride search ships in Phase 3. */
export default function HomeScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const me = useMe();
  const vehicles = useVehicles();
  const verification = useVerification();
  const user = me.data;
  if (!user?.profile) return null;

  const offersRides = user.rolePreference !== 'PASSENGER';
  const name = [user.profile.firstName, user.profile.lastName].filter(Boolean).join(' ');
  const step = verification.data?.nextStep;

  return (
    <Screen scroll>
      <View style={styles.top}>
        <Logo size={30} />
      </View>

      <View style={styles.identity}>
        <Avatar name={name} size={64} verified={user.verification.identity === 'APPROVED'} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="title2" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="footnote" color="textSecondary">
            {user.homeCity?.name ?? 'No city'} · Member since {new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
          </Text>
        </View>
      </View>

      <Card variant="muted" padding={14}>
        <View style={styles.stats}>
          <Stat value={user.stats.ratingCount ? user.stats.ratingAverage.toFixed(1) : '—'} label={user.stats.ratingCount ? `${user.stats.ratingCount} ratings` : 'No ratings yet'} />
          <View style={[styles.sep, { backgroundColor: colors.border }]} />
          <Stat value={`${Math.round(user.stats.reliabilityScore)}%`} label="Reliability" />
          <View style={[styles.sep, { backgroundColor: colors.border }]} />
          <Stat value={String(user.stats.completedTrips)} label="Trips" />
        </View>
      </Card>

      <View style={{ marginTop: 16 }}>
        <Banner tone="info" title="Ride search is on its way" message="Finding and offering rides arrive in the next update. Set up your profile and verification now." />
      </View>

      <Text variant="overline" color="textSecondary" style={styles.section}>
        {offersRides ? 'Driver verification' : 'Verification'}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/verification')}
        style={({ pressed }) => [styles.verify, { borderRadius: radius.md, borderColor: colors.border, backgroundColor: pressed ? colors.surfaceMuted : colors.surface }]}
      >
        <View style={[styles.verifyIcon, { backgroundColor: colors.accentSubtle, borderRadius: radius.sm }]}>
          <ShieldCheck size={20} color={colors.textPrimary} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyStrong">{offersRides ? 'Get verified to offer rides' : 'Verify your identity'}</Text>
          {verification.isPending ? (
            <Skeleton width={90} height={20} radius={10} />
          ) : offersRides && step ? (
            <View style={{ gap: 4 }}>
              <StatusBadge label={nextStepPresentation[step].label} tone={nextStepPresentation[step].tone} />
              <Text variant="footnote" color="textSecondary">
                {nextStepPresentation[step].detail}
              </Text>
            </View>
          ) : (
            <Text variant="footnote" color="textSecondary">
              {user.verification.identity ? verificationStatusPresentation[user.verification.identity].label : 'Optional for passengers — builds trust with drivers'}
            </Text>
          )}
        </View>
        <ChevronRight size={18} color={colors.textTertiary} />
      </Pressable>

      <Text variant="overline" color="textSecondary" style={styles.section}>
        Account
      </Text>
      <Card padding={0}>
        <ListRow icon={UserRound} title="Edit profile" onPress={() => router.push('/profile/edit')} />
        <Divider inset={64} />
        <ListRow
          icon={Car}
          title="Vehicles"
          subtitle={vehicles.data ? (vehicles.data.length ? `${vehicles.data.length} added` : 'None added') : undefined}
          onPress={() => router.push('/vehicles')}
        />
        <Divider inset={64} />
        <ListRow icon={HeartHandshake} title="Emergency contacts" subtitle="Alerted if you use SOS" onPress={() => router.push('/emergency-contacts')} />
        <Divider inset={64} />
        <ListRow icon={Settings} title="Settings" subtitle="Sessions, email, privacy" onPress={() => router.push('/settings')} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: 8, paddingBottom: 20 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  stats: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  sep: { width: 1, alignSelf: 'stretch' },
  section: { marginTop: 24, marginBottom: 10 },
  verify: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: 1 },
  verifyIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
