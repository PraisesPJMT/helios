import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY_THEMES, NIGHT_THEMES, PAIRS } from './appearance';
import { contrast, hexToOklch, isHex, makeAccent, normalHex, oklchToHex, over, SOFT, themeFromHex } from './colours';

const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');

/** The variables of one `[data-x='y'] { … }` block in tokens.css. */
function block(attr: string, value: string): Record<string, string> {
  const at = css.indexOf(`[data-${attr}='${value}'] {`);
  if (at < 0) throw new Error(`No block for ${attr}=${value}`);
  const body = css.slice(at, css.indexOf('\n}', at));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6,8})/g)].map((m) => [m[1]!, m[2]!.slice(0, 7)]));
}

const SURFACES = ['bg-canvas', 'bg-surface', 'bg-raised', 'bg-inset'];

describe('hex', () => {
  it('reads three and six digits, with or without #', () => {
    expect(normalHex('#ABC')).toBe('#aabbcc');
    expect(normalHex('1f2430')).toBe('#1f2430');
    expect(isHex('#12345')).toBe(false);
    expect(isHex('#ggg000')).toBe(false);
    expect(isHex('')).toBe(false);
  });

  it('goes to OKLCH and back', () => {
    for (const hex of ['#000000', '#ffffff', '#1f2430', '#c2410c', '#4adba2']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });

  it('measures contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });
});

describe('every theme', () => {
  const themes = [...Object.keys(DAY_THEMES), ...Object.keys(NIGHT_THEMES)];

  it('has a pair for each new theme', () => {
    const paired = Object.values(PAIRS).flatMap((p) => [p.day, p.night]);
    expect(paired.sort()).toEqual(themes.sort());
  });

  it.each(themes)('%s: text reads on every surface', (theme) => {
    const t = block('theme', theme);
    for (const bg of SURFACES) {
      expect(contrast(t['text-primary']!, t[bg]!), `primary on ${bg}`).toBeGreaterThanOrEqual(7);
      expect(contrast(t['text-secondary']!, t[bg]!), `secondary on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t['text-tertiary']!, t[bg]!), `tertiary on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(themes)('%s: surfaces can be told apart', (theme) => {
    const t = block('theme', theme);
    expect(t['border-subtle']).not.toBe(t['bg-surface']);
    expect(t['border-strong']).not.toBe(t['border-subtle']);
  });
});

describe('accents', () => {
  const accents = ['sun', 'indigo', 'rose', 'sky', 'mint'];

  it.each(accents)('%s reads on its soft background, on light and dark themes', (accent) => {
    const a = block('accent', accent);
    const light = a['accent-on-light']!;
    const dark = a['accent-on-dark']!;
    expect(contrast(light, over(light, SOFT.light, '#ffffff'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(dark, over(dark, SOFT.dark, '#2c333e'))).toBeGreaterThanOrEqual(4.5);
    for (const day of Object.keys(DAY_THEMES)) expect(contrast(light, block('theme', day)['bg-surface']!), day).toBeGreaterThanOrEqual(4.5);
    for (const night of Object.keys(NIGHT_THEMES)) expect(contrast(dark, block('theme', night)['bg-surface']!), night).toBeGreaterThanOrEqual(4.5);
  });

  it('makes a readable accent from any colour', () => {
    for (const hex of ['#ffff00', '#00ffff', '#ffffff', '#000000', '#2563eb', '#ff00ff']) {
      const a = makeAccent(hex);
      expect(contrast(a['accent-on-light'], '#ffffff'), hex).toBeGreaterThanOrEqual(4.5);
      expect(contrast(a['accent-on-dark'], '#2c333e'), hex).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('leaves an accent that already reads alone', () => {
    expect(makeAccent('#1d4ed8')['accent-on-light']).toBe('#1d4ed8');
  });
});

describe('a theme from your colour', () => {
  it.each(['#ff0000', '#ffffff', '#000000', '#1f2430', '#f4efe6', '#00ff88'])('%s makes readable light and dark themes', (hex) => {
    for (const kind of ['light', 'dark'] as const) {
      const t = themeFromHex(hex, kind);
      for (const bg of SURFACES) {
        expect(contrast(t['text-primary'], t[bg as keyof typeof t]), `${kind} ${bg}`).toBeGreaterThanOrEqual(7);
        expect(contrast(t['text-tertiary'], t[bg as keyof typeof t]), `${kind} ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('keeps a dark theme dark and a light theme light, whatever colour is picked', () => {
    expect(hexToOklch(themeFromHex('#ffffff', 'dark')['bg-canvas']).l).toBeLessThan(0.35);
    expect(hexToOklch(themeFromHex('#000000', 'light')['bg-canvas']).l).toBeGreaterThan(0.9);
  });
});
