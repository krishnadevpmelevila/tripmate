import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  label,
  variant = 'primary',
  size = 'lg',
  icon: Icon,
  loading = false,
  fullWidth = false,
  disabled,
  ...rest
}: ButtonProps) {
  const { colors, radius, layout } = useTheme();
  const isDisabled = disabled || loading;

  const palette = {
    primary: {
      bg: colors.primary,
      pressed: colors.primaryPressed,
      fg: colors.onPrimary,
      border: 'transparent',
    },
    accent: {
      bg: colors.accent,
      pressed: colors.accentPressed,
      fg: colors.textOnAccent,
      border: 'transparent',
    },
    secondary: {
      bg: colors.surface,
      pressed: colors.surfaceMuted,
      fg: colors.textPrimary,
      border: colors.borderStrong,
    },
    ghost: {
      bg: 'transparent',
      pressed: colors.surfaceMuted,
      fg: colors.textPrimary,
      border: 'transparent',
    },
    danger: { bg: colors.danger, pressed: colors.dangerText, fg: '#FFFFFF', border: 'transparent' },
  }[variant];

  const height = layout.buttonHeight[size];
  const iconSize = size === 'sm' ? 16 : 18;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: loading }}
      disabled={isDisabled}
      hitSlop={size === 'sm' ? 6 : 0}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          paddingHorizontal: size === 'sm' ? 14 : 20,
          borderRadius: radius.md,
          backgroundColor: pressed ? palette.pressed : palette.bg,
          borderColor: palette.border,
          opacity: isDisabled ? 0.45 : 1,
          ...(fullWidth ? { alignSelf: 'stretch' as const } : {}),
        },
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={styles.row}>
          {Icon ? <Icon size={iconSize} color={palette.fg} strokeWidth={2.2} /> : null}
          <Text
            variant={size === 'sm' ? 'subhead' : 'bodyStrong'}
            style={{ color: palette.fg }}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
