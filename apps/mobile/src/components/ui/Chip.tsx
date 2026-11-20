import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

export interface ChipProps {
  label: string;
  icon?: LucideIcon;
  selected?: boolean;
  /** Without onPress the chip is a static tag (e.g. a match reason). */
  onPress?: () => void;
  tone?: 'default' | 'brand';
}

export function Chip({
  label,
  icon: Icon,
  selected = false,
  onPress,
  tone = 'default',
}: ChipProps) {
  const { colors, radius } = useTheme();
  const bg = selected ? colors.primary : tone === 'brand' ? colors.accentSubtle : colors.surface;
  const fg = selected
    ? colors.onPrimary
    : tone === 'brand'
      ? colors.accentText
      : colors.textPrimary;
  const border = selected || tone === 'brand' ? 'transparent' : colors.borderStrong;

  const content = (
    <View
      style={[styles.row, { backgroundColor: bg, borderColor: border, borderRadius: radius.pill }]}
    >
      {Icon ? <Icon size={14} color={fg} strokeWidth={2.4} /> : null}
      <Text variant="subhead" style={{ color: fg }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => pressed && { opacity: 0.8 }}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
});
