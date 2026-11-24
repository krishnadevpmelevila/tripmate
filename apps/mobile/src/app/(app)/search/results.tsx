import { useRouter } from 'expo-router';
import { SearchX } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { RouteMap } from '@/components/map/RouteMap';
import { MatchCard } from '@/components/ride/MatchCard';
import { Banner, Card, EmptyState, Screen, ScreenHeader, Text } from '@/components/ui';
import { useSearchStore } from '@/features/mobility/api';
import { fmtDay, fmtTime } from '@/features/mobility/format';
import { useTheme } from '@/theme';

/** M-S2 — Results: the best match's route on the map, ranked cards below. */
export default function ResultsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { query, result } = useSearchStore();
  if (!query || !result) {
    return (
      <Screen>
        <ScreenHeader title="Results" />
        <EmptyState title="No search yet" action={{ label: 'Start a search', onPress: () => router.replace('/search') }} />
      </Screen>
    );
  }
  const top = result.results[0];
  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16 }}>
        <ScreenHeader title={`${query.origin.label} → ${query.destination.label}`} />
        <Text variant="footnote" color="textSecondary" style={{ marginTop: -4, marginBottom: 10 }}>
          {fmtDay(query.departAt)} around {fmtTime(query.departAt)} · {query.seats} seat{query.seats === 1 ? '' : 's'}
        </Text>
      </View>
      <RouteMap
        height={180}
        routes={top ? [top.route.polyline] : []}
        markers={[
          { id: 'from', kind: 'origin', lat: query.origin.lat, lng: query.origin.lng },
          { id: 'to', kind: 'destination', lat: query.destination.lat, lng: query.destination.lng },
          ...(top ? [{ id: 'pickup', kind: 'pickup' as const, lat: top.pickup.lat, lng: top.pickup.lng }] : []),
        ]}
      />
      <ScrollView style={{ flex: 1, backgroundColor: colors.surfaceMuted }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        {result.approximateRouting ? <Banner tone="info" title="Development routing" message="Times and distances are estimates (no Maps key configured)." /> : null}
        {result.results.length === 0 ? (
          <Card padding={0}>
            <EmptyState
              icon={SearchX}
              title="No rides match yet"
              message="Try a different time, or a pickup point nearer a main road."
              action={{ label: 'Change search', onPress: () => router.back() }}
            />
          </Card>
        ) : (
          <>
            <Text variant="footnote" color="textSecondary">
              {result.results.length} ride{result.results.length === 1 ? '' : 's'} · best match first
            </Text>
            {result.results.map((m) => (
              <MatchCard key={m.matchId} match={m} onPress={() => router.push(`/ride/${m.matchId}`)} />
            ))}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
