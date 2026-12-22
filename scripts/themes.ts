/**
 * Writes the dark themes and the new light ones into src/styles/tokens.css from their recipes, and
 * each accent's shades. Run with: node --experimental-strip-types scripts/themes.ts
 * Graphite and the first five light themes are kept as drawn in Figma.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { makeAccent, makeTheme, type ThemeRecipe } from '../src/lib/colours.ts';

export const RECIPES: Record<string, ThemeRecipe> = {
  midnight: { kind: 'dark', l: 0.235, c: 0.022, h: 258 },
  dusk: { kind: 'dark', l: 0.25, c: 0.022, h: 295 },
  forest: { kind: 'dark', l: 0.245, c: 0.02, h: 160 },
  eclipse: { kind: 'dark', l: 0, c: 0, h: 0 },
  ink: { kind: 'dark', l: 0.215, c: 0.006, h: 70 },
  ocean: { kind: 'dark', l: 0.25, c: 0.024, h: 220 },
  mocha: { kind: 'dark', l: 0.255, c: 0.013, h: 60 },
  sand: { kind: 'light', l: 0.955, c: 0.014, h: 85 },
  mist: { kind: 'light', l: 0.96, c: 0.012, h: 235 },
  lilac: { kind: 'light', l: 0.958, c: 0.014, h: 305 },
};

/** Each accent as drawn for light and for dark themes; only moved as far as contrast needs. */
export const ACCENT_BASES: Record<string, [string, string]> = {
  sun: ['#c2410c', '#ffb224'], indigo: ['#4f46e5', '#9fa1ff'], rose: ['#be123c', '#ff7a95'], sky: ['#0369a1', '#5cc4f5'], mint: ['#047857', '#4adba2'],
};

const file = new URL('../src/styles/tokens.css', import.meta.url);
let css = readFileSync(file, 'utf8');

const block = (selector: string, body: Record<string, string>, scheme?: string) =>
  `${selector} {\n${scheme ? `  color-scheme: ${scheme};\n` : ''}${Object.entries(body).map(([k, v]) => `  --${k}: ${v};`).join('\n')}\n}`;

/** Puts a block in place of the one with the same selector, or at the end of the themes. */
const put = (selector: string, text: string) => {
  const at = css.indexOf(`${selector} {`);
  if (at >= 0) {
    const end = css.indexOf('\n}', at) + 2;
    css = css.slice(0, at) + text + css.slice(end);
  } else {
    const first = css.indexOf("[data-accent='sun']");
    css = css.slice(0, first) + text + '\n\n' + css.slice(first);
  }
};

for (const [name, recipe] of Object.entries(RECIPES)) {
  const t = makeTheme(recipe);
  const accent = recipe.kind === 'dark'
    ? { 'accent-default': 'var(--accent-on-dark)', 'accent-soft': 'var(--accent-soft-dark)' }
    : { 'accent-default': 'var(--accent-on-light)', 'accent-soft': 'var(--accent-soft-light)' };
  const { 'accent-contrast': contrastText, ...rest } = t;
  put(`[data-theme='${name}']`, block(`[data-theme='${name}']`, { ...rest, ...accent, 'accent-contrast': contrastText }, recipe.kind));
}
for (const [name, base] of Object.entries(ACCENT_BASES)) put(`[data-accent='${name}']`, block(`[data-accent='${name}']`, { ...makeAccent(...base) }));

writeFileSync(file, css);
console.log('tokens.css written');
