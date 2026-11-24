/**
 * TripMate design tokens — the single source of truth for every surface
 * (React Native app, Next.js admin, Next.js website). See docs/DESIGN_SYSTEM.md.
 */

/** Raw brand palette. Prefer semantic `colors` in product code. */
export const palette = {
  green900: '#17221D',
  green800: '#20352A', // primary dark green
  green700: '#2C4638',
  green600: '#3D5A4A',
  green100: '#E3EAE5',
  green50: '#F0F4F1',
  lime500: '#A7D94B', // primary accent
  lime600: '#93C53A',
  lime700: '#6E9A22',
  lime100: '#EEF7DB',
  grey600: '#6B756F',
  grey500: '#8A938D',
  grey400: '#AEB6B0',
  grey300: '#CFD6D0',
  grey200: '#E7EBE7',
  grey100: '#F6F7F5',
  white: '#FFFFFF',
  success: '#278451',
  successSubtle: '#E5F3EA',
  warning: '#D99A32',
  warningText: '#94600F',
  warningSubtle: '#FBF1E1',
  danger: '#D94F4F',
  dangerText: '#B23B3B',
  dangerSubtle: '#FBE9E9',
  liveBlue: '#2F6FDE', // live position only; blue reads as "moving vehicle" on any map
} as const;

export interface ColorScheme {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceRaised: string;
  surfaceInverse: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;
  textOnAccent: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  accent: string;
  accentPressed: string;
  accentSubtle: string;
  accentText: string;
  success: string;
  successSubtle: string;
  warning: string;
  warningText: string;
  warningSubtle: string;
  danger: string;
  dangerText: string;
  dangerSubtle: string;
  focusRing: string;
  overlay: string;
  mapRoute: string;
  mapRouteAlt: string;
  mapPickup: string;
  mapDropoff: string;
  mapDriver: string;
}

export const colors: { light: ColorScheme; dark: ColorScheme } = {
  light: {
    background: palette.white,
    surface: palette.white,
    surfaceMuted: palette.grey100,
    surfaceRaised: palette.white,
    surfaceInverse: palette.green800,
    textPrimary: palette.green900,
    textSecondary: palette.grey600,
    textTertiary: palette.grey500,
    textInverse: palette.white,
    textOnAccent: palette.green900,
    border: palette.grey200,
    borderStrong: palette.grey300,
    primary: palette.green800,
    primaryPressed: palette.green900,
    onPrimary: palette.white,
    accent: palette.lime500,
    accentPressed: palette.lime600,
    accentSubtle: palette.lime100,
    accentText: palette.lime700,
    success: palette.success,
    successSubtle: palette.successSubtle,
    warning: palette.warning,
    warningText: palette.warningText,
    warningSubtle: palette.warningSubtle,
    danger: palette.danger,
    dangerText: palette.dangerText,
    dangerSubtle: palette.dangerSubtle,
    focusRing: palette.lime600,
    overlay: 'rgba(23, 34, 29, 0.48)',
    mapRoute: palette.green800,
    mapRouteAlt: palette.grey400,
    mapPickup: palette.lime500,
    mapDropoff: palette.green800,
    mapDriver: palette.liveBlue,
  },
  dark: {
    background: '#0F1612',
    surface: '#151E19',
    surfaceMuted: '#1B2620',
    surfaceRaised: '#1F2B24',
    surfaceInverse: '#F0F4F1',
    textPrimary: '#EEF2EF',
    textSecondary: '#A3ADA6',
    textTertiary: '#7D877F',
    textInverse: palette.green900,
    textOnAccent: palette.green900,
    border: '#26332B',
    borderStrong: '#34443A',
    primary: palette.lime500,
    primaryPressed: palette.lime600,
    onPrimary: palette.green900,
    accent: palette.lime500,
    accentPressed: palette.lime600,
    accentSubtle: '#253319',
    accentText: palette.lime500,
    success: '#4FB27A',
    successSubtle: '#183324',
    warning: '#E5AE52',
    warningText: '#E5AE52',
    warningSubtle: '#352914',
    danger: '#E57272',
    dangerText: '#EE8A8A',
    dangerSubtle: '#3A1D1D',
    focusRing: palette.lime500,
    overlay: 'rgba(0, 0, 0, 0.6)',
    mapRoute: palette.lime500,
    mapRouteAlt: '#5D6A62',
    mapPickup: palette.lime500,
    mapDropoff: '#EEF2EF',
    mapDriver: '#5B93F0',
  },
};

export const fontFamily = {
  sans: 'Inter',
  sansFallback:
    "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Malayalam', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export interface TextStyleToken {
  fontSize: number;
  lineHeight: number;
  fontWeight: (typeof fontWeight)[keyof typeof fontWeight];
  letterSpacing?: number;
  textTransform?: 'uppercase';
}

/** Type scale (px / pt). Mobile-first; web uses the same values. */
export const typography = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.6 },
  title1: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4 },
  title2: { fontSize: 21, lineHeight: 27, fontWeight: '600', letterSpacing: -0.2 },
  title3: { fontSize: 18, lineHeight: 24, fontWeight: '600', letterSpacing: -0.1 },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  bodyStrong: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  callout: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  overline: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
} as const satisfies Record<string, TextStyleToken>;
export type TypographyVariant = keyof typeof typography;

/** 4-point spacing scale. */
export const spacing = {
  0: 0,
  0.5: 2,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;
export type SpacingKey = keyof typeof spacing;

/** Corner radii. Cards stay modest; only chips/pills are fully round. */
export const radius = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  sheet: 20,
  pill: 999,
} as const;

/** Layout constants. */
export const layout = {
  screenGutter: 16,
  minTouchTarget: 44,
  buttonHeight: { sm: 36, md: 44, lg: 52 },
  inputHeight: 52,
  tabBarHeight: 64,
  maxContentWidth: 1200,
} as const;

/** Elevation: subtle, warm-neutral shadows. */
export const shadow = {
  none: { color: 'transparent', offsetY: 0, blur: 0, opacity: 0, elevation: 0 },
  sm: { color: '#17221D', offsetY: 1, blur: 3, opacity: 0.06, elevation: 1 },
  md: { color: '#17221D', offsetY: 4, blur: 14, opacity: 0.08, elevation: 4 },
  lg: { color: '#17221D', offsetY: 10, blur: 30, opacity: 0.12, elevation: 10 },
  sheet: { color: '#17221D', offsetY: -4, blur: 24, opacity: 0.1, elevation: 16 },
} as const;
export type ShadowKey = keyof typeof shadow;

/** Motion — short and functional; respect reduced-motion. */
export const motion = {
  duration: { instant: 80, fast: 150, base: 220, slow: 320 },
  easing: {
    standard: [0.2, 0, 0, 1] as const,
    decelerate: [0, 0, 0, 1] as const,
    accelerate: [0.3, 0, 1, 1] as const,
  },
} as const;

export const zIndex = {
  base: 0,
  sticky: 10,
  sheet: 20,
  overlay: 30,
  modal: 40,
  toast: 50,
} as const;

export const breakpoints = { sm: 640, md: 768, lg: 1024, xl: 1280 } as const;

export const tokens = {
  palette,
  colors,
  fontFamily,
  fontWeight,
  typography,
  spacing,
  radius,
  layout,
  shadow,
  motion,
  zIndex,
  breakpoints,
} as const;
