import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/ui';
import { useTheme } from '@/theme';

/** Match score 0–100 as a ring. */
export function ScoreRing({ score, size = 46 }: { score: number; size?: number }) {
  const { colors } = useTheme();
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={`${score}% match`}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.accentSubtle} strokeWidth={4} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.accent} strokeWidth={4} fill="none" strokeDasharray={`${(c * score) / 100} ${c}`} strokeLinecap="round" />
      </Svg>
      <Text variant="subhead">{score}</Text>
    </View>
  );
}
