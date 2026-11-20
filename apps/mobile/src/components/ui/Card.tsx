import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { elevation, useTheme } from '@/theme';

export interface CardProps {
  children: ReactNode;
  variant?: 'elevated' | 'outlined' | 'muted';
  padding?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Card({
  children,
  variant = 'outlined',
  padding = 16,
  onPress,
  accessibilityLabel,
  style,
}: CardProps) {
  const { colors, radius } = useTheme();
  const base: ViewStyle = {
    padding,
    borderRadius: radius.md,
    backgroundColor: variant === 'muted' ? colors.surfaceMuted : colors.surfaceRaised,
    borderWidth: variant === 'outlined' ? 1 : 0,
    borderColor: colors.border,
    ...(variant === 'elevated' ? elevation('md') : {}),
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { backgroundColor: colors.surfaceMuted }, style]}
    >
      {children}
    </Pressable>
  );
}
