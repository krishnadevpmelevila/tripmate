import { bookingModePresentation } from '@/features/system/presentation';
import { useCities, useServiceHealth } from '@/features/system/api';
import { Logo } from '@/components/brand/Logo';
import {
  Banner,
  Card,
  Divider,
  ErrorState,
  ListRow,
  Screen,
  Skeleton,
  StatusBadge,
  Text,
} from '@/components/ui';
import { useRouter } from 'expo-router';
import { Database, MapPin, Palette, Server, Zap } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

/**
 * Phase 1 entry screen: brand, plus a live view of the API and city configuration.
 * Replaced by the onboarding flow (M-A1…A7) in Phase 2.
 */
export default function WelcomeScreen() {
  const router = useRouter();
  const health = useServiceHealth();
  const cities = useCities();

  return (
    <Screen scroll>
      <View style={styles.header}>
        <Logo />
      </View>

      <View style={styles.hero}>
        <Text variant="display" accessibilityRole="header">
          Share the ride.{'\n'}Make the journey better.
        </Text>
        <Text variant="body" color="textSecondary">
          Carpool and bikepool with people heading your way — every day, both ways.
        </Text>
      </View>

      <Banner
        tone="info"
        title="Developer preview"
        message="Phone sign-in and ride booking are being built. This screen shows the live connection to the TripMate API."
      />

      <Text variant="overline" color="textSecondary" style={styles.section}>
        Service status
      </Text>
      <Card padding={0}>
        {health.isPending ? (
          <View style={styles.pad}>
            <Skeleton height={18} width="60%" />
            <Skeleton height={18} width="40%" />
          </View>
        ) : health.isError ? (
          <ErrorState
            title="Can't reach the API"
            message={health.error.message}
            action={{ label: 'Try again', onPress: () => void health.refetch() }}
          />
        ) : (
          <>
            <ListRow
              icon={Server}
              title="API"
              subtitle={`Version ${health.data.version}`}
              trailing={
                <StatusBadge
                  label={health.data.status === 'ok' ? 'Ready' : 'Degraded'}
                  tone={health.data.status === 'ok' ? 'success' : 'warning'}
                />
              }
            />
            <Divider inset={64} />
            <ListRow
              icon={Database}
              title="Database"
              subtitle={health.data.checks['database']?.message}
              trailing={<CheckBadge status={health.data.checks['database']?.status} />}
            />
            <Divider inset={64} />
            <ListRow
              icon={Zap}
              title="Cache & queues"
              trailing={<CheckBadge status={health.data.checks['redis']?.status} />}
            />
          </>
        )}
      </Card>

      <Text variant="overline" color="textSecondary" style={styles.section}>
        Cities
      </Text>
      <Card padding={0}>
        {cities.isPending ? (
          <View style={styles.pad}>
            <Skeleton height={18} width="50%" />
          </View>
        ) : cities.isError ? (
          <ErrorState
            title="Cities unavailable"
            message={cities.error.message}
            action={{ label: 'Try again', onPress: () => void cities.refetch() }}
          />
        ) : cities.data.length === 0 ? (
          <View style={styles.pad}>
            <Text variant="callout" color="textSecondary">
              No cities are configured yet. Run the reference seed on the API.
            </Text>
          </View>
        ) : (
          cities.data.map((c, i) => {
            const mode = bookingModePresentation[c.bookingMode];
            return (
              <View key={c.id}>
                {i > 0 ? <Divider inset={64} /> : null}
                <ListRow
                  icon={MapPin}
                  title={`${c.name}, ${c.state}`}
                  subtitle={`${mode.detail} · ${c.supportedVehicleTypes.map((v) => (v === 'CAR' ? 'Cars' : 'Bikes')).join(' & ')}`}
                  trailing={<StatusBadge label={mode.label} tone={mode.tone} />}
                />
              </View>
            );
          })
        )}
      </Card>

      {__DEV__ ? (
        <>
          <Text variant="overline" color="textSecondary" style={styles.section}>
            Developer
          </Text>
          <Card padding={0}>
            <ListRow
              icon={Palette}
              title="Design system"
              subtitle="Tokens and components"
              onPress={() => router.push('/dev/design-system')}
            />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function CheckBadge({ status }: { status: string | undefined }) {
  return status === 'ok' ? (
    <StatusBadge label="OK" tone="success" />
  ) : (
    <StatusBadge label="Down" tone="danger" />
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 12, paddingBottom: 28 },
  hero: { gap: 12, marginBottom: 24 },
  section: { marginTop: 28, marginBottom: 10 },
  pad: { padding: 16, gap: 10 },
});
