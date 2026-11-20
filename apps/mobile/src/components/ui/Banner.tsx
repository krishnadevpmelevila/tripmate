import {
  AlertTriangle,
  CheckCircle2,
  Info,
  OctagonAlert,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

const ICONS: Record<BannerTone, LucideIcon> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: OctagonAlert,
};

export function Banner({
  tone = 'info',
  title,
  message,
}: {
  tone?: BannerTone;
  title: string;
  message?: string;
}) {
  const { colors, radius } = useTheme();
  const map = {
    info: { bg: colors.surfaceMuted, fg: colors.textPrimary },
    success: { bg: colors.successSubtle, fg: colors.success },
    warning: { bg: colors.warningSubtle, fg: colors.warningText },
    danger: { bg: colors.dangerSubtle, fg: colors.dangerText },
  }[tone];
  const Icon = ICONS[tone];
  return (
    <View
      accessibilityRole={tone === 'danger' || tone === 'warning' ? 'alert' : undefined}
      style={[styles.wrap, { backgroundColor: map.bg, borderRadius: radius.md }]}
    >
      <Icon size={18} color={map.fg} strokeWidth={2.2} />
      <View style={styles.text}>
        <Text variant="subhead" style={{ color: map.fg }}>
          {title}
        </Text>
        {message ? (
          <Text variant="footnote" color="textSecondary">
            {message}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 10, padding: 12, alignItems: 'flex-start' },
  text: { flex: 1, gap: 2 },
});
