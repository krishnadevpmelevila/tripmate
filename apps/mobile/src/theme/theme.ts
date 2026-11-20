import {
  colors,
  layout,
  radius,
  shadow,
  spacing,
  typography,
  type ColorScheme,
  type ShadowKey,
  type TypographyVariant,
} from '@tripmate/ui';
import type { TextStyle, ViewStyle } from 'react-native';

/** Inter is bundled per weight; Android needs the explicit family for each weight. */
export const fontFamilyByWeight = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
} as const;

export function textStyle(variant: TypographyVariant): TextStyle {
  const t = typography[variant];
  return {
    fontFamily: fontFamilyByWeight[t.fontWeight],
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    ...('letterSpacing' in t ? { letterSpacing: t.letterSpacing } : {}),
    ...('textTransform' in t ? { textTransform: t.textTransform } : {}),
  };
}

export function elevation(key: ShadowKey): ViewStyle {
  const s = shadow[key];
  if (s.opacity === 0) return {};
  const n = parseInt(s.color.slice(1), 16);
  const rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  return { boxShadow: `0px ${s.offsetY}px ${s.blur}px rgba(${rgb}, ${s.opacity})` };
}

export type SchemeName = 'light' | 'dark';

export interface Theme {
  scheme: SchemeName;
  colors: ColorScheme;
  spacing: typeof spacing;
  radius: typeof radius;
  layout: typeof layout;
}

export function buildTheme(scheme: SchemeName): Theme {
  return { scheme, colors: colors[scheme], spacing, radius, layout };
}
