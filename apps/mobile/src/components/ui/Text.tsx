import type { ColorScheme, TypographyVariant } from '@tripmate/ui';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { textStyle, useTheme } from '@/theme';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  color?: keyof ColorScheme;
  align?: 'left' | 'center' | 'right';
}

export function Text({
  variant = 'body',
  color = 'textPrimary',
  align,
  style,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      style={[textStyle(variant), { color: colors[color] }, align && { textAlign: align }, style]}
      {...rest}
    />
  );
}
