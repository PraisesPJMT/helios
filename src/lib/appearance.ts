import { createStore } from './store';
import { sunTimes } from './sun';
import { minutes } from './time';

export const PAIRS = {
  'open-sky': { name: 'Open sky', day: 'daylight', night: 'midnight' },
  horizon: { name: 'Horizon', day: 'dawn', night: 'dusk' },
  woodland: { name: 'Woodland', day: 'meadow', night: 'forest' },
  contrast: { name: 'Contrast', day: 'paper', night: 'eclipse' },
  slate: { name: 'Slate', day: 'stone', night: 'graphite' },
} as const;

export type DayTheme = (typeof PAIRS)[keyof typeof PAIRS]['day'];
export type NightTheme = (typeof PAIRS)[keyof typeof PAIRS]['night'];

export const DAY_THEMES: Record<DayTheme, string> = {
  daylight: 'Cool and clear',
  dawn: 'Warm pink',
  meadow: 'Soft green',
  paper: 'Pure white, strongest contrast',
  stone: 'Neutral grey',
};
export const NIGHT_THEMES: Record<NightTheme, string> = {
  midnight: 'Deep blue',
  dusk: 'Violet',
  forest: 'Deep green',
  eclipse: 'True black, strongest contrast',
  graphite: 'Neutral grey',
};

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
  accent: 'sun' | 'indigo' | 'rose' | 'sky' | 'mint' | 'mono';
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
  roundness: 'round',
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

/** The colours a fade blends. The accent follows, as it differs on light and dark themes. */
const FADED = [
  '--bg-canvas', '--bg-surface', '--bg-raised', '--bg-inset', '--text-primary', '--text-secondary', '--text-tertiary', '--border-subtle',
  '--border-strong', '--status-danger', '--status-success', '--status-warning', '--status-info', '--accent-default', '--accent-soft', '--accent-contrast',
];

/** Blends the colours of two themes on the page, or clears a blend that is over. */
export function applyFade(fade: Fade | null): void {
  const html = document.documentElement;
  if (!fade) {
    for (const name of FADED) html.style.removeProperty(name);
    return;
  }
  const probe = (theme: string) => {
    const el = document.createElement('div');
    el.dataset.theme = theme;
    el.hidden = true;
    html.append(el);
    const style = getComputedStyle(el);
    const values = FADED.map((name) => style.getPropertyValue(name).trim());
    el.remove();
    return values;
  };
  const from = probe(fade.from);
  const to = probe(fade.to);
  const share = Math.round(fade.progress * 100);
  FADED.forEach((name, i) => html.style.setProperty(name, `color-mix(in oklab, ${from[i]} ${100 - share}%, ${to[i]})`));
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
