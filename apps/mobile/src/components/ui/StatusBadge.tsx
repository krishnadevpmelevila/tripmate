import { toneColors, type StatusTone } from '@tripmate/ui';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

export interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
}

/** Compact status indicator. Colour is never the only signal — the label is always shown. */
export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const { colors, radius } = useTheme();
  const { fg, bg } = toneColors(colors, tone);
  return (
    <View style={[styles.badge, { backgroundColor: bg, borderRadius: radius.pill }]}>
      <View style={[styles.dot, { backgroundColor: fg }]} />
      <Text variant="caption" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
