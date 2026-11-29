import { describe, expect, it } from 'vitest';
import baseCss from '../../src/web/styles/base.css?raw';
import tokensCss from '../../src/web/styles/tokens.css?raw';

/** Reads `--name: value;` declarations from the tokens file. */
function readTokens(css: string): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const match of css.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const [, name, value] = match;
    if (name && value) tokens.set(name, value.trim());
  }
  return tokens;
}

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const n = Number.parseInt(m[1], 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const tokens = readTokens(tokensCss);
const colour = (name: string): string => {
  const value = tokens.get(name);
  if (!value) throw new Error(`Missing token --${name}`);
  return value;
};

describe('design tokens: exact brand values', () => {
  it.each([
    ['color-ink', '#1b1f2a'],
    ['color-primary', '#0b5cad'],
    ['color-verified', '#166534'],
    ['color-caution', '#8a4b00'],
    ['color-caution-bg', '#fff4e0'],
    ['color-critical', '#a4161a'],
    ['color-critical-bg', '#fdecec'],
    ['color-neutral', '#6b7280'],
    ['color-surface', '#f6f7f9'],
  ])('--%s is %s', (name, value) => {
    expect(colour(name).toLowerCase()).toBe(value);
  });

  it('uses a 16px base, 1.5 line height, 4px spacing, 6px radius and 36px targets', () => {
    expect(tokens.get('text-base')).toBe('1rem');
    expect(tokens.get('line-height')).toBe('1.5');
    expect(tokens.get('space-1')).toBe('0.25rem');
    expect(tokens.get('space-2')).toBe('0.5rem');
    expect(tokens.get('radius')).toContain('0.375rem');
    expect(tokens.get('target-min')).toContain('2.25rem');
  });

  it('follows a 1.25 type scale', () => {
    const steps = ['text-base', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl'].map((name) =>
      Number.parseFloat(tokens.get(name) ?? 'NaN'),
    );
    for (let i = 1; i < steps.length; i += 1) {
      expect((steps[i] ?? 0) / (steps[i - 1] ?? 1)).toBeCloseTo(1.25, 1);
    }
  });

  it('uses a system font stack with no web fonts', () => {
    expect(tokens.get('font-sans')).toContain('system-ui');
    expect(`${tokensCss}${baseCss}`).not.toMatch(/@font-face|@import|url\(/i);
  });

  it('keeps monospace for hashes and codes only', () => {
    expect(baseCss).toMatch(
      /\.mono,\s*code,\s*kbd,\s*samp\s*\{[^}]*font-family: var\(--font-mono\)/,
    );
    expect(baseCss).not.toMatch(/body\s*\{[^}]*--font-mono/);
  });
});

describe('design tokens: contrast (WCAG 2.2 AA)', () => {
  // jsdom cannot compute colour, so axe's contrast rule does not run in tests. This covers it.
  const textPairs: [string, string, string][] = [
    ['ink on white', 'color-ink', 'color-white'],
    ['ink on surface', 'color-ink', 'color-surface'],
    ['primary link on white', 'color-primary', 'color-white'],
    ['primary on surface', 'color-primary', 'color-surface'],
    ['white on primary button', 'color-white', 'color-primary'],
    ['white on primary hover', 'color-white', 'color-primary-hover'],
    ['white on danger button', 'color-white', 'color-critical'],
    ['white on danger hover', 'color-white', 'color-critical-hover'],
    ['verified on white', 'color-verified', 'color-white'],
    ['caution on its background', 'color-caution', 'color-caution-bg'],
    ['critical on its background', 'color-critical', 'color-critical-bg'],
    ['critical error text on white', 'color-critical', 'color-white'],
    ['neutral hint text on white', 'color-neutral', 'color-white'],
    ['neutral hint text on surface', 'color-neutral', 'color-surface'],
  ];

  it.each(textPairs)('%s has at least 4.5:1', (_label, fg, bg) => {
    expect(contrastRatio(colour(fg), colour(bg))).toBeGreaterThanOrEqual(4.5);
  });

  const nonTextPairs: [string, string, string][] = [
    ['input border on white', 'color-neutral', 'color-white'],
    ['focus ring on white', 'color-primary', 'color-white'],
    ['focus ring on surface', 'color-primary', 'color-surface'],
    ['error marker on white', 'color-critical', 'color-white'],
  ];

  it.each(nonTextPairs)('%s has at least 3:1', (_label, fg, bg) => {
    expect(contrastRatio(colour(fg), colour(bg))).toBeGreaterThanOrEqual(3);
  });
});

describe('base styles: accessibility behaviours', () => {
  it('honours prefers-reduced-motion', () => {
    expect(baseCss).toContain('@media (prefers-reduced-motion: reduce)');
    expect(baseCss).toMatch(/transition-duration:\s*0\.01ms/);
  });

  it('draws a 3px Primary focus ring with a 2px white offset', () => {
    expect(tokens.get('focus-ring')).toBe(
      '0 0 0 2px var(--color-white), 0 0 0 5px var(--color-primary)',
    );
    expect(baseCss).toMatch(/:focus-visible\s*\{[^}]*box-shadow:\s*var\(--focus-ring\)/);
  });

  it('keeps a transparent outline so forced-colours mode still shows focus', () => {
    expect(baseCss).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px solid transparent/);
  });

  it('uses tabular numerals for amounts', () => {
    expect(baseCss).toMatch(/\.amount\s*\{[^}]*tabular-nums/);
  });
});
