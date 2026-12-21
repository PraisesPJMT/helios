export const PAIRS = {
  'open-sky': { name: 'Open sky', day: 'daylight', night: 'midnight' },
  horizon: { name: 'Horizon', day: 'dawn', night: 'dusk' },
  woodland: { name: 'Woodland', day: 'meadow', night: 'forest' },
  contrast: { name: 'Contrast', day: 'paper', night: 'eclipse' },
  slate: { name: 'Slate', day: 'stone', night: 'graphite' },
} as const;

export type DayTheme = (typeof PAIRS)[keyof typeof PAIRS]['day'];
export type NightTheme = (typeof PAIRS)[keyof typeof PAIRS]['night'];

export interface Appearance {
  /** Stored separately, not as a pair id, so people can mix their own pair. */
  day: DayTheme;
  night: NightTheme;
  /** 'sun' (real sunrise and sunset) is designed but not built yet. */
  schedule: 'times' | 'system' | 'day' | 'night';
  dayStart: string;
  nightStart: string;
  accent: 'sun' | 'indigo' | 'rose' | 'sky' | 'mint' | 'mono';
  roundness: 'sharp' | 'soft' | 'round' | 'pill';
  density: 'compact' | 'cozy' | 'spacious';
}

export const DEFAULT_APPEARANCE: Appearance = {
  day: 'daylight',
  night: 'midnight',
  schedule: 'times',
  dayStart: '06:30',
  nightStart: '18:30',
  accent: 'sun',
  roundness: 'round',
  density: 'cozy',
};

export function minutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

const minuteOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

/** True from `start` up to `end`, including spans that cross midnight. */
export function isWithin(now: number, start: number, end: number): boolean {
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

export function isDay(a: Appearance, now: Date, systemDark: boolean): boolean {
  switch (a.schedule) {
    case 'day':
      return true;
    case 'night':
      return false;
    case 'system':
      return !systemDark;
    case 'times':
      return isWithin(minuteOfDay(now), minutes(a.dayStart), minutes(a.nightStart));
  }
}

/** Where the sun (or moon) sits on the arc: 0 at its rise, 1 at its set. */
export function arcProgress(a: Appearance, now: Date): number {
  const n = minuteOfDay(now);
  const day = minutes(a.dayStart);
  const night = minutes(a.nightStart);
  const sunUp = isWithin(n, day, night);
  const [from, to] = sunUp ? [day, night] : [night, day];
  const wrap = (x: number) => (x + 1440) % 1440;
  return wrap(n - from) / (wrap(to - from) || 1440);
}

const KEY = 'helios:appearance';

/** localStorage is synchronous, so the right theme is set before the first paint. */
export function loadAppearance(): Appearance {
  try {
    return { ...DEFAULT_APPEARANCE, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function saveAppearance(a: Appearance): void {
  localStorage.setItem(KEY, JSON.stringify(a));
}

export function applyAppearance(a: Appearance, now = new Date()): void {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  Object.assign(document.documentElement.dataset, {
    theme: isDay(a, now, dark) ? a.day : a.night,
    accent: a.accent,
    roundness: a.roundness,
    density: a.density,
  });
}
