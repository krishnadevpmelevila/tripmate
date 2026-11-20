import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Shows a chevron and makes the row pressable. */
  onPress?: () => void;
  destructive?: boolean;
}

export function ListRow({
  title,
  subtitle,
  icon: Icon,
  leading,
  trailing,
  onPress,
  destructive,
}: ListRowProps) {
  const { colors, radius } = useTheme();
  const content = (pressed: boolean) => (
    <View style={[styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      {leading ??
        (Icon ? (
          <View
            style={[styles.icon, { backgroundColor: colors.surfaceMuted, borderRadius: radius.sm }]}
          >
            <Icon size={18} color={destructive ? colors.dangerText : colors.textPrimary} />
          </View>
        ) : null)}
      <View style={styles.text}>
        <Text variant="body" color={destructive ? 'dangerText' : 'textPrimary'} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" color="textSecondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {onPress ? <ChevronRight size={18} color={colors.textTertiary} /> : null}
    </View>
  );
  if (!onPress) return content(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
    >
      {({ pressed }) => content(pressed)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
