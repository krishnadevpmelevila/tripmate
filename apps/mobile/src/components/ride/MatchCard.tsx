import type { MatchResult } from '@tripmate/types';
import { Bike, Car } from 'lucide-react-native';
import { View } from 'react-native';
import { Card, Chip, Divider, Text } from '@/components/ui';
import { fmtMoney, fmtTime, fmtWalk } from '@/features/mobility/format';
import { useTheme } from '@/theme';
import { MemberRow } from './MemberRow';
import { ScoreRing } from './ScoreRing';

/** A search result: score, times, walk, contribution, reasons and the driver's trust signals. */
export function MatchCard({ match, onPress }: { match: MatchResult; onPress: () => void }) {
  const { colors } = useTheme();
  const VehicleIcon = match.vehicle.type === 'BIKE' ? Bike : Car;
  return (
    <Card variant="elevated" onPress={onPress} accessibilityLabel={`${match.score}% match, leaves ${fmtTime(match.pickup.eta)}, ${fmtMoney(match.contribution)}`}>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <ScoreRing score={match.score} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'baseline' }}>
              <Text variant="title3">{fmtTime(match.pickup.eta)}</Text>
              <Text variant="subhead" color="textSecondary">
                → {fmtTime(match.dropoff.eta)}
              </Text>
            </View>
            <Text variant="footnote" color="textSecondary">
              Pickup {fmtWalk(match.pickup.walkMeters)}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="title3">{fmtMoney(match.contribution)}</Text>
            <Text variant="caption" color="textSecondary">
              {match.contribution ? 'contribution' : 'no contribution'}
            </Text>
          </View>
        </View>
        {match.reasons.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {match.reasons.slice(0, 3).map((r) => (
              <Chip key={r} label={r} tone="brand" />
            ))}
          </View>
        ) : null}
        <Divider />
        <MemberRow
          member={match.driver}
          size={40}
          trailing={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <VehicleIcon size={15} color={colors.textSecondary} />
              <Text variant="footnote" color="textSecondary">
                {match.seatsAvailable} seat{match.seatsAvailable === 1 ? '' : 's'}
              </Text>
            </View>
          }
        />
      </View>
    </Card>
  );
}
