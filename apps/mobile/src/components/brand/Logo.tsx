import { palette } from '@tripmate/ui';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Text } from '@/components/ui';

/** TripMate mark: two stops joined by a shared route. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <View aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Rect width={32} height={32} rx={9} fill={palette.green800} />
        <Path
          d="M9.5 22.5C9.5 15 22.5 17 22.5 9.5"
          stroke={palette.lime500}
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
        <Circle cx={9.5} cy={22.5} r={3.2} fill={palette.white} />
        <Circle cx={22.5} cy={9.5} r={3.2} fill={palette.lime500} />
      </Svg>
    </View>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="TripMate">
      <LogoMark size={size} />
      <Text variant={size >= 40 ? 'title1' : 'title2'}>TripMate</Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 10 } });
