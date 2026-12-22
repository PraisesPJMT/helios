/**
 * Colour maths for themes: OKLCH, which changes lightness the way eyes see it, contrast as WCAG
 * measures it, and the rules that build a whole theme or accent from one colour. The built-in themes
 * in tokens.css were made with the same rules (`scripts/themes.mjs`), so a theme made from a picked
 * colour looks like one of them. No side effects.
 */

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const toLinear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const fromLinear = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

/** "#1e293b" or "1e293b" or "#abc". Undefined for anything else. */
export function readHex(text: string): [number, number, number] | undefined {
  const m = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(text.trim());
  if (!m) return;
  const hex = m[1]!.length === 3 ? [...m[1]!].map((d) => d + d).join('') : m[1]!;
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
}

export const isHex = (text: string) => readHex(text) !== undefined;

/** "#abc" as "#aabbcc", lower case, or undefined. */
export function normalHex(text: string): string | undefined {
  const rgb = readHex(text);
  return rgb && toHex(rgb);
}

const toHex = (rgb: number[]) => `#${rgb.map((x) => Math.round(clamp(x) * 255).toString(16).padStart(2, '0')).join('')}`;

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = (readHex(hex) ?? [0, 0, 0]).map(toLinear) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.hypot(A, B);
  return { l: L, c, h: c < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

function oklchToRgb({ l, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
}

const inGamut = (rgb: number[]) => rgb.every((x) => x >= -1e-4 && x <= 1 + 1e-4);

/** The nearest colour a screen can show: chroma is lowered until it fits, as a hue shift would look wrong. */
export function oklchToHex(colour: Oklch): string {
  let { c } = colour;
  let rgb = oklchToRgb({ ...colour, l: clamp(colour.l) });
  while (!inGamut(rgb) && c > 0) {
    c = Math.max(0, c - 0.002);
    rgb = oklchToRgb({ ...colour, l: clamp(colour.l), c });
  }
  return toHex(rgb.map(fromLinear));
}

const luminance = (hex: string) => {
  const [r, g, b] = (readHex(hex) ?? [0, 0, 0]).map(toLinear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** `top` laid over `under` at `alpha`, as a soft accent sits on a card. */
export function over(top: string, alpha: number, under: string): string {
  const [t, u] = [readHex(top) ?? [0, 0, 0], readHex(under) ?? [0, 0, 0]];
  return toHex(t.map((x, i) => x * alpha + u[i]! * (1 - alpha)));
}

// ---- Themes

export type Tokens = Record<
  | 'bg-canvas' | 'bg-surface' | 'bg-raised' | 'bg-inset' | 'text-primary' | 'text-secondary' | 'text-tertiary' | 'border-subtle'
  | 'border-strong' | 'status-danger' | 'status-success' | 'status-warning' | 'status-info' | 'accent-contrast',
  string
>;

export interface ThemeRecipe {
  kind: 'light' | 'dark';
  /** The canvas: its lightness, and the hue and chroma every grey takes a little of. */
  l: number;
  c: number;
  h: number;
}

const STATUS = {
  light: { 'status-danger': '#b42318', 'status-success': '#157347', 'status-warning': '#8a5200', 'status-info': '#1d5fbf', 'accent-contrast': '#ffffff' },
  dark: { 'status-danger': '#ff8a82', 'status-success': '#4cc38a', 'status-warning': '#f5b83d', 'status-info': '#6cb2ff', 'accent-contrast': '#14110a' },
};

/** Raises (or lowers) a text colour's lightness until it reads at `ratio` on every background given. */
function readable(text: Oklch, backgrounds: string[], ratio: number, step: number): string {
  let colour = text;
  for (let i = 0; i < 80; i++) {
    const hex = oklchToHex(colour);
    if (backgrounds.every((bg) => contrast(hex, bg) >= ratio)) return hex;
    colour = { ...colour, l: clamp(colour.l + step) };
  }
  return oklchToHex(colour);
}

/**
 * A whole theme from its canvas. Steps between the surfaces are even and large enough to see, the
 * greys keep only a trace of the hue, and every text colour reads at 4.5 to 1 on every surface.
 */
export function makeTheme({ kind, l, c, h }: ThemeRecipe): Tokens {
  const grey = (lightness: number, chroma = c) => oklchToHex({ l: lightness, c: chroma, h });
  if (kind === 'dark') {
    // A canvas of pure black keeps its surfaces lifted from it, for screens that turn black pixels off.
    const base = Math.max(l, 0.08);
    const canvas = grey(l);
    const inset = grey(Math.max(0, l - 0.03));
    const surface = grey(base + 0.045);
    const raised = grey(base + 0.085);
    const all = [canvas, inset, surface, raised];
    return {
      'bg-canvas': canvas,
      'bg-surface': surface,
      'bg-raised': raised,
      'bg-inset': inset,
      'text-primary': readable({ l: 0.95, c: Math.min(c, 0.01), h }, all, 12, 0.01),
      'text-secondary': readable({ l: 0.8, c: c * 0.8, h }, all, 7, 0.01),
      'text-tertiary': readable({ l: 0.7, c: c * 0.8, h }, all, 4.6, 0.01),
      'border-subtle': grey(base + 0.11),
      'border-strong': grey(base + 0.22),
      ...STATUS.dark,
    };
  }
  const canvas = grey(l);
  const surface = grey(Math.min(1, l + 0.025), c * 0.6);
  const raised = grey(Math.min(1, l + 0.035), c * 0.4);
  const inset = grey(l - 0.035);
  const all = [canvas, inset, surface, raised];
  return {
    'bg-canvas': canvas,
    'bg-surface': surface,
    'bg-raised': raised,
    'bg-inset': inset,
    'text-primary': readable({ l: 0.22, c: Math.min(c * 1.5, 0.03), h }, all, 12, -0.01),
    'text-secondary': readable({ l: 0.42, c: Math.min(c * 1.5, 0.03), h }, all, 7, -0.01),
    'text-tertiary': readable({ l: 0.5, c: Math.min(c * 1.5, 0.03), h }, all, 4.6, -0.01),
    'border-subtle': grey(l - 0.065),
    'border-strong': grey(l - 0.2),
    ...STATUS.light,
  };
}

/** A theme from a colour someone picked: its hue, a little of its chroma, its lightness kept in range. */
export function themeFromHex(hex: string, kind: 'light' | 'dark'): Tokens {
  const { l, c, h } = hexToOklch(hex);
  return makeTheme(
    kind === 'dark'
      ? { kind, l: clamp(l, 0.16, 0.28), c: Math.min(c, 0.05), h }
      : { kind, l: clamp(l, 0.93, 0.985), c: Math.min(c, 0.04), h },
  );
}

// ---- Accents

export interface Accent {
  'accent-on-light': string;
  'accent-on-dark': string;
  'accent-soft-light': string;
  'accent-soft-dark': string;
}

/** How much of the accent its soft background holds, on light and on dark themes. */
export const SOFT = { light: 0.12, dark: 0.16 };
/**
 * What an accent must read on: the lightest and darkest surfaces of each kind of theme, and the
 * surfaces its soft background is laid over.
 */
const ON = {
  light: { plain: ['#ffffff', '#e4e4e7'], tinted: ['#ffffff', '#f3f5f8'] },
  dark: { plain: ['#000000', '#404146'], tinted: ['#36373b', '#2c333e'] },
};

function shade(colour: Oklch, kind: 'light' | 'dark', step: number): string {
  const { plain, tinted } = ON[kind];
  let c = colour;
  for (let i = 0; i < 200; i++) {
    const hex = oklchToHex(c);
    const under = [...plain, ...tinted.map((bg) => over(hex, SOFT[kind], bg))];
    if (under.every((bg) => contrast(hex, bg) >= 4.5)) return hex;
    c = { ...c, l: clamp(c.l + step) };
  }
  return oklchToHex(c);
}

const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

/**
 * An accent from one colour, or one for each kind of theme: darkened only as far as it must be to read
 * on light themes, even on its own soft background, and lightened only as far as it must be on dark ones.
 */
export function makeAccent(hex: string, onDark = hex): Accent {
  const light = shade(hexToOklch(hex), 'light', -0.005);
  const dark = shade(hexToOklch(onDark), 'dark', 0.005);
  return {
    'accent-on-light': light,
    'accent-on-dark': dark,
    'accent-soft-light': alpha(light, SOFT.light),
    'accent-soft-dark': alpha(dark, SOFT.dark),
  };
}
