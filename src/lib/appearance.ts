import { type Accent, makeAccent, normalHex, themeFromHex, type Tokens } from './colours';
import { createStore } from './store';
import { sunTimes } from './sun';
import { minutes } from './time';

export const PAIRS = {
  'open-sky': { name: 'Open sky', day: 'daylight', night: 'midnight' },
  horizon: { name: 'Horizon', day: 'dawn', night: 'dusk' },
  woodland: { name: 'Woodland', day: 'meadow', night: 'forest' },
  contrast: { name: 'Contrast', day: 'paper', night: 'eclipse' },
  slate: { name: 'Slate', day: 'stone', night: 'graphite' },
  desert: { name: 'Desert', day: 'sand', night: 'mocha' },
  coast: { name: 'Coast', day: 'mist', night: 'ocean' },
  studio: { name: 'Studio', day: 'lilac', night: 'ink' },
} as const;

/** A theme made from a colour the person picked, one for light and one for dark. */
export const CUSTOM_LIGHT = 'custom-light';
export const CUSTOM_DARK = 'custom-dark';
export type DayTheme = (typeof PAIRS)[keyof typeof PAIRS]['day'] | typeof CUSTOM_LIGHT;
export type NightTheme = (typeof PAIRS)[keyof typeof PAIRS]['night'] | typeof CUSTOM_DARK;
export type BuiltInDay = Exclude<DayTheme, typeof CUSTOM_LIGHT>;
export type BuiltInNight = Exclude<NightTheme, typeof CUSTOM_DARK>;

export const DAY_THEMES: Record<BuiltInDay, string> = {
  daylight: 'Cool and clear',
  dawn: 'Warm pink',
  meadow: 'Soft green',
  paper: 'Pure white, strongest contrast',
  stone: 'Neutral grey',
  sand: 'Warm sand',
  mist: 'Cool blue-grey',
  lilac: 'Soft lilac',
};
export const NIGHT_THEMES: Record<BuiltInNight, string> = {
  midnight: 'Blue-grey',
  dusk: 'Muted violet',
  forest: 'Muted green',
  eclipse: 'True black, strongest contrast',
  graphite: 'Neutral grey',
  ink: 'Warm near-black',
  ocean: 'Deep teal',
  mocha: 'Warm brown',
};

export const isLightTheme = (theme: string): theme is DayTheme => theme === CUSTOM_LIGHT || theme in DAY_THEMES;
/** "Sand", or "Your colour" for a theme made from a picked colour. */
export const themeName = (theme: string) => (theme.startsWith('custom') ? 'Your colour' : theme[0]!.toUpperCase() + theme.slice(1));

export interface Appearance {
  /** A pair that follows the schedule, or one theme that stays on day and night. */
  mode: 'pair' | 'light' | 'dark';
  /** The single themes. Null until one is picked, which means the one from the pair. */
  light: DayTheme | null;
  dark: NightTheme | null;
  /** The pair. Stored as two themes, not as a pair id, so people can mix their own. */
  day: DayTheme;
  night: NightTheme;
  /** Only used by a pair. */
  schedule: 'sun' | 'times' | 'system';
  dayStart: string;
  nightStart: string;
  /** A focus session that began at night keeps the night theme until it ends. */
  focusDark: boolean;
  /** Day and night blend into each other over FADE minutes, from the time the schedule changes. */
  fade: boolean;
  accent: 'sun' | 'indigo' | 'rose' | 'sky' | 'mint' | 'mono' | 'custom';
  /** Colours the person typed or picked, as "#rrggbb": the accent, and the canvas of each custom theme. */
  customAccent: string;
  customLight: string;
  customDark: string;
  roundness: 'sharp' | 'soft' | 'round' | 'pill';
  density: 'compact' | 'cozy' | 'spacious';
}

export const DEFAULT_APPEARANCE: Appearance = {
  mode: 'pair',
  light: null,
  dark: null,
  day: 'daylight',
  night: 'midnight',
  schedule: 'times',
  dayStart: '06:30',
  nightStart: '18:30',
  focusDark: false,
  fade: true,
  accent: 'sun',
  customAccent: '#2563eb',
  customLight: '#f4efe6',
  customDark: '#1f2430',
  roundness: 'soft',
  density: 'cozy',
};

const minuteOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

/** True from `start` up to `end`, including spans that cross midnight. */
export function isWithin(now: number, start: number, end: number): boolean {
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

export interface Place {
  lat: number;
  lon: number;
}

/** When day and night start, in minutes after midnight. */
export function dayTimes(a: Appearance, now: Date, place: Place | null): { day: number; night: number } {
  if (a.schedule === 'sun' && place) {
    const sun = sunTimes(now, place.lat, place.lon);
    if (sun === 'up') return { day: 0, night: 1440 };
    if (sun === 'down') return { day: 0, night: 0 };
    return { day: Math.floor(minuteOfDay(sun.rise)), night: Math.floor(minuteOfDay(sun.set)) };
  }
  return { day: minutes(a.dayStart), night: minutes(a.nightStart) };
}

/** Whether a pair shows its day theme. */
export function isDay(a: Appearance, now: Date, systemDark: boolean, place: Place | null = null): boolean {
  switch (a.schedule) {
    case 'system':
      return !systemDark;
    case 'sun':
    case 'times': {
      const { day, night } = dayTimes(a, now, place);
      return isWithin(minuteOfDay(now), day, night);
    }
  }
}

/** Where the sun (or moon) sits on the arc: 0 at its rise, 1 at its set. */
export function dayArc(a: Appearance, now: Date, place: Place | null = null) {
  const n = minuteOfDay(now);
  const { day, night } = dayTimes(a, now, place);
  const sunUp = isWithin(n, day, night);
  const [from, to] = sunUp ? [day, night] : [night, day];
  const wrap = (x: number) => (x + 1440) % 1440;
  const length = wrap(to - from) || 1440;
  return { sunUp, from, to, length, progress: wrap(n - from) / length };
}

/** "Always day" and "Always night" used to be schedules. They are now a single theme. */
export function migrateAppearance(saved: object): object {
  const { schedule, ...rest } = saved as { schedule?: string; day?: DayTheme; night?: NightTheme };
  if (schedule === 'day') return { ...rest, mode: 'light', light: rest.day ?? DEFAULT_APPEARANCE.day };
  if (schedule === 'night') return { ...rest, mode: 'dark', dark: rest.night ?? DEFAULT_APPEARANCE.night };
  return saved;
}

export const appearanceStore = createStore('helios:appearance', DEFAULT_APPEARANCE, migrateAppearance);

export const lightTheme = (a: Appearance) => a.light ?? a.day;
export const darkTheme = (a: Appearance) => a.dark ?? a.night;

/** Kept apart from the appearance, which will be synced. The location must stay on this computer. */
export const placeStore = createStore<{ place: Place | null }>('helios:place', { place: null });

/**
 * "Switch day and night" on a pair: what the schedule said when it was pressed. It holds until
 * the schedule says something else. Kept on this computer.
 */
export const switchStore = createStore<{ while: 'day' | 'night' | null }>('helios:switched', { while: null });

/** Day or night as the schedule has it, before any switch. */
export function scheduledDay(a: Appearance, now: Date, systemDark: boolean, place: Place | null, focusSince?: number): boolean {
  const dark = a.focusDark && a.schedule === 'times' && focusSince !== undefined && !isDay(a, new Date(focusSince), systemDark, place);
  return !dark && isDay(a, now, systemDark, place);
}

export function activeTheme(a: Appearance, now: Date, systemDark: boolean, place: Place | null, focusSince?: number, switched: 'day' | 'night' | null = null) {
  if (a.mode === 'light') return lightTheme(a);
  if (a.mode === 'dark') return darkTheme(a);
  const day = scheduledDay(a, now, systemDark, place, focusSince);
  const flipped = switched === (day ? 'day' : 'night');
  return day !== flipped ? a.day : a.night;
}

/** How long day and night take to blend into each other. */
export const FADE = 30;

export interface Fade {
  from: DayTheme | NightTheme;
  to: DayTheme | NightTheme;
  /** 0 just after the change, near 1 at its end. */
  progress: number;
}

/**
 * Whether the theme is part way from one to the other: for FADE minutes after the schedule changes,
 * only for a pair on a clock schedule, and not while "Switch day and night" holds or focus keeps it dark.
 */
export function themeFade(a: Appearance, now: Date, place: Place | null, active: DayTheme | NightTheme, switched: 'day' | 'night' | null = null): Fade | null {
  if (!a.fade || a.mode !== 'pair' || a.schedule === 'system' || switched || a.day === (a.night as string)) return null;
  const { day, night } = dayTimes(a, now, place);
  if (day === night || (day === 0 && night === 1440)) return null;
  const n = minuteOfDay(now);
  const since = (start: number) => (n - start + 1440) % 1440;
  if (active === a.day && since(day) < FADE) return { from: a.night, to: a.day, progress: since(day) / FADE };
  if (active === a.night && since(night) < FADE) return { from: a.day, to: a.night, progress: since(night) / FADE };
  return null;
}

const TOKEN_NAMES: (keyof Tokens)[] = [
  'bg-canvas', 'bg-surface', 'bg-raised', 'bg-inset', 'text-primary', 'text-secondary', 'text-tertiary', 'border-subtle',
  'border-strong', 'status-danger', 'status-success', 'status-warning', 'status-info', 'accent-contrast',
];

/** A theme made from a picked colour. Undefined for the built-in ones, which tokens.css holds. */
export function customTokens(a: Appearance, theme: DayTheme | NightTheme): Tokens | undefined {
  if (theme === CUSTOM_LIGHT) return themeFromHex(normalHex(a.customLight) ?? DEFAULT_APPEARANCE.customLight, 'light');
  if (theme === CUSTOM_DARK) return themeFromHex(normalHex(a.customDark) ?? DEFAULT_APPEARANCE.customDark, 'dark');
}

/** The picked accent's shades, or undefined for a built-in accent. */
export const customAccent = (a: Appearance): Accent | undefined =>
  a.accent === 'custom' ? makeAccent(normalHex(a.customAccent) ?? DEFAULT_APPEARANCE.customAccent) : undefined;

/** What a theme's own colours are, as CSS custom properties, for a preview of it anywhere on the page. */
export function themeStyle(a: Appearance, theme: DayTheme | NightTheme): Record<string, string> {
  const tokens = customTokens(a, theme);
  if (!tokens) return {};
  const kind = theme === CUSTOM_LIGHT ? 'light' : 'dark';
  return {
    ...Object.fromEntries(TOKEN_NAMES.map((name) => [`--${name}`, tokens[name]])),
    '--accent-default': `var(--accent-on-${kind})`,
    '--accent-soft': `var(--accent-soft-${kind})`,
    colorScheme: kind,
  };
}

/** The colours of a theme as the page would show them. */
function tokensOf(a: Appearance, theme: DayTheme | NightTheme): Tokens {
  const custom = customTokens(a, theme);
  if (custom) return custom;
  const el = document.createElement('div');
  el.dataset.theme = theme;
  el.hidden = true;
  document.documentElement.append(el);
  const style = getComputedStyle(el);
  const tokens = Object.fromEntries(TOKEN_NAMES.map((name) => [name, style.getPropertyValue(`--${name}`).trim()])) as Tokens;
  el.remove();
  return tokens;
}

const PAINTED = [...TOKEN_NAMES.map((n) => `--${n}`), '--accent-default', '--accent-soft', '--accent-on-light', '--accent-on-dark', '--accent-soft-light', '--accent-soft-dark', 'color-scheme'];

/**
 * The colours laid over tokens.css on `<html>`: a theme or accent made from a picked colour, and the
 * blend of a fade. Everything else is left to the stylesheet, so this clears what it no longer needs.
 */
export function applyColours(a: Appearance, theme: DayTheme | NightTheme, fade: Fade | null): void {
  const html = document.documentElement.style;
  for (const name of PAINTED) html.removeProperty(name);
  const accent = customAccent(a);
  if (accent) for (const [name, value] of Object.entries(accent)) html.setProperty(`--${name}`, value);
  for (const [name, value] of Object.entries(themeStyle(a, theme))) {
    if (name === 'colorScheme') html.setProperty('color-scheme', value);
    else html.setProperty(name, value);
  }
  if (!fade) return;
  const [from, to] = [tokensOf(a, fade.from), tokensOf(a, fade.to)];
  const share = Math.round(fade.progress * 100);
  const mix = (x: string, y: string) => `color-mix(in oklab, ${x} ${100 - share}%, ${y})`;
  for (const name of TOKEN_NAMES) html.setProperty(`--${name}`, mix(from[name], to[name]));
  // The accent has a shade for light themes and one for dark ones; it moves from one to the other.
  const [k1, k2] = [isLightTheme(fade.from) ? 'light' : 'dark', isLightTheme(fade.to) ? 'light' : 'dark'];
  html.setProperty('--accent-default', mix(`var(--accent-on-${k1})`, `var(--accent-on-${k2})`));
  html.setProperty('--accent-soft', mix(`var(--accent-soft-${k1})`, `var(--accent-soft-${k2})`));
}

export function applyAppearance(a: Appearance, theme: DayTheme | NightTheme): void {
  Object.assign(document.documentElement.dataset, {
    theme,
    accent: a.accent,
    roundness: a.roundness,
    density: a.density,
  });
}

/** Asks the browser where this computer is. Rounded to about 10 km, which moves sunrise by under a minute. */
export function findPlace(): Promise<Place> {
  const round = (x: number) => Math.round(x * 10) / 10;
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: round(coords.latitude), lon: round(coords.longitude) }),
      reject,
      { timeout: 15_000, maximumAge: 86_400_000 },
    ),
  );
}
