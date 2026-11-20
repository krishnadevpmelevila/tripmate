import { describe, expect, it } from 'vitest';
import { colors, palette, renderTokensCss } from './index.js';

/** WCAG relative luminance contrast ratio. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, bl] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

describe('brand palette', () => {
  it('uses the specified brand colours', () => {
    expect(palette.green800).toBe('#20352A');
    expect(palette.lime500).toBe('#A7D94B');
    expect(colors.light.textPrimary).toBe('#17221D');
    expect(colors.light.textSecondary).toBe('#6B756F');
    expect(colors.light.border).toBe('#E7EBE7');
    expect(colors.light.surfaceMuted).toBe('#F6F7F5');
  });
});

describe('accessibility', () => {
  const AA = 4.5;
  it.each(['light', 'dark'] as const)('%s: text meets WCAG AA on surfaces', (mode) => {
    const c = colors[mode];
    for (const fg of [c.textPrimary, c.textSecondary, c.dangerText, c.warningText, c.success]) {
      expect(contrast(fg, c.surface)).toBeGreaterThanOrEqual(AA);
    }
    expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(AA);
    expect(contrast(c.textOnAccent, c.accent)).toBeGreaterThanOrEqual(AA);
  });
});

describe('css output', () => {
  it('emits light and dark variables', () => {
    const css = renderTokensCss();
    expect(css).toContain('--tm-color-primary: #20352A;');
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain('prefers-color-scheme: dark');
  });
});
