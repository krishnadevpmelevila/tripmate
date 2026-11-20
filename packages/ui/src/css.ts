import {
  colors,
  fontFamily,
  layout,
  radius,
  shadow,
  spacing,
  typography,
  type ColorScheme,
} from './tokens.js';

const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

function hexToRgb(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function schemeVars(scheme: ColorScheme): string[] {
  return Object.entries(scheme).map(([k, v]) => `  --tm-color-${kebab(k)}: ${v};`);
}

/**
 * Renders the tokens as CSS custom properties. Dark mode follows the OS unless
 * the page pins a theme with data-theme="light" | "dark" on <html>.
 */
export function renderTokensCss(): string {
  const base: string[] = [
    `  --tm-font-sans: ${fontFamily.sansFallback};`,
    `  --tm-font-mono: ${fontFamily.mono};`,
    ...Object.entries(spacing).map(
      ([k, v]) => `  --tm-space-${String(k).replace('.', '_')}: ${v}px;`,
    ),
    ...Object.entries(radius).map(([k, v]) => `  --tm-radius-${k}: ${v}px;`),
    ...Object.entries(typography).flatMap(([k, t]) => [
      `  --tm-text-${kebab(k)}-size: ${t.fontSize}px;`,
      `  --tm-text-${kebab(k)}-line: ${t.lineHeight}px;`,
      `  --tm-text-${kebab(k)}-weight: ${t.fontWeight};`,
    ]),
    ...Object.entries(shadow).map(
      ([k, s]) =>
        `  --tm-shadow-${k}: ${s.opacity === 0 ? 'none' : `0 ${s.offsetY}px ${s.blur}px rgba(${hexToRgb(s.color)}, ${s.opacity})`};`,
    ),
    `  --tm-touch-target: ${layout.minTouchTarget}px;`,
    `  --tm-max-content: ${layout.maxContentWidth}px;`,
  ];
  const light = schemeVars(colors.light);
  const dark = schemeVars(colors.dark);
  return [
    '/* Generated from @tripmate/ui tokens.ts — do not edit by hand. */',
    ':root {',
    ...base,
    ...light,
    '  color-scheme: light;',
    '}',
    '@media (prefers-color-scheme: dark) {',
    '  :root:not([data-theme="light"]) {',
    ...dark.map((l) => `  ${l}`),
    '    color-scheme: dark;',
    '  }',
    '}',
    ':root[data-theme="dark"] {',
    ...dark,
    '  color-scheme: dark;',
    '}',
    '',
  ].join('\n');
}
