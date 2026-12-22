import { describe, expect, it } from 'vitest';
import { activeTheme, type Appearance, dayArc, dayTimes, migrateAppearance, DEFAULT_APPEARANCE as base, isDay } from './appearance';

const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);

describe('focus', () => {
  it('keeps the night theme for a session that began at night', () => {
    const a = { ...base, focusDark: true };
    const theme = (since?: number) => activeTheme(a, at(6, 40), false, null, since);
    expect(theme(at(6, 20).getTime())).toBe('midnight');
    expect(theme(at(6, 35).getTime())).toBe('daylight');
    expect(theme()).toBe('daylight');
  });
});

describe('isDay', () => {
  it('switches exactly at the set times', () => {
    expect(isDay(base, at(6, 29), false)).toBe(false);
    expect(isDay(base, at(6, 30), false)).toBe(true);
    expect(isDay(base, at(18, 29), false)).toBe(true);
    expect(isDay(base, at(18, 30), false)).toBe(false);
  });

  it('handles a day that crosses midnight', () => {
    const late = { ...base, dayStart: '14:00', nightStart: '02:00' };
    expect(isDay(late, at(1), false)).toBe(true);
    expect(isDay(late, at(3), false)).toBe(false);
  });

  it('follows the computer', () => {
    expect(isDay({ ...base, schedule: 'system' }, at(12), true)).toBe(false);
    expect(isDay({ ...base, schedule: 'system' }, at(23), false)).toBe(true);
  });
});

describe('activeTheme', () => {
  const theme = (a: Partial<Appearance>, h: number) => activeTheme({ ...base, ...a }, at(h), false, null);

  it('switches a pair by the schedule', () => {
    expect(theme({ day: 'dawn', night: 'forest' }, 12)).toBe('dawn');
    expect(theme({ day: 'dawn', night: 'forest' }, 23)).toBe('forest');
  });

  it('keeps a single theme on day and night, whatever the schedule', () => {
    for (const hour of [12, 23]) {
      expect(theme({ mode: 'light', light: 'paper' }, hour)).toBe('paper');
      expect(theme({ mode: 'dark', dark: 'eclipse', schedule: 'system' }, hour)).toBe('eclipse');
    }
  });

  it('starts a single theme from the pair', () => {
    expect(theme({ mode: 'light', day: 'dawn' }, 23)).toBe('dawn');
    expect(theme({ mode: 'dark', night: 'dusk' }, 12)).toBe('dusk');
  });
});

describe('migrateAppearance', () => {
  const load = (saved: object): Appearance => ({ ...base, ...migrateAppearance(saved) });

  it('turns "Always day" and "Always night" into the matching single theme', () => {
    expect(load({ schedule: 'day', day: 'meadow', night: 'dusk', accent: 'rose' })).toEqual({
      ...base, mode: 'light', light: 'meadow', day: 'meadow', night: 'dusk', accent: 'rose',
    });
    expect(load({ schedule: 'night', night: 'forest' })).toEqual({ ...base, mode: 'dark', dark: 'forest', night: 'forest' });
    expect(load({ schedule: 'night' })).toMatchObject({ mode: 'dark', dark: 'midnight', schedule: 'times' });
  });

  it('leaves everything else alone', () => {
    expect(load({})).toEqual(base);
    expect(load({ schedule: 'sun', day: 'dawn' })).toEqual({ ...base, schedule: 'sun', day: 'dawn' });
  });
});

const arcProgress = (a: Appearance, now: Date) => dayArc(a, now).progress;

describe('dayArc', () => {
  it('runs from 0 to 1 by day, then again by night', () => {
    expect(arcProgress(base, at(6, 30))).toBe(0);
    expect(arcProgress(base, at(12, 30))).toBeCloseTo(0.5);
    expect(arcProgress(base, at(18, 30))).toBe(0);
    expect(arcProgress(base, at(0, 30))).toBeCloseTo(0.5);
  });
});

describe('sunrise to sunset', () => {
  const sun: Appearance = { ...base, schedule: 'sun' };

  it('uses the set times until a location is known', () => {
    expect(dayTimes(sun, at(12), null)).toEqual({ day: 390, night: 1110 });
  });

  it('handles places where the sun never rises or never sets', () => {
    const north = { lat: 78.2, lon: 15.6 };
    expect(isDay(sun, at(12), false, north)).toBe(false);
    expect(isDay(sun, new Date(2026, 5, 21, 0, 30), false, north)).toBe(true);
    expect(dayArc(sun, at(12), north).progress).toBeCloseTo(0.5);
  });
});

describe('fade between day and night', async () => {
  const { themeFade } = await import('./appearance');
  const a: Appearance = { ...base, dayStart: '06:30', nightStart: '18:30' };
  it('blends for half an hour after the schedule changes', () => {
    expect(themeFade(a, at(6, 45), null, 'daylight')).toEqual({ from: 'midnight', to: 'daylight', progress: 0.5 });
    expect(themeFade(a, at(18, 30), null, 'midnight')).toMatchObject({ from: 'daylight', to: 'midnight', progress: 0 });
    expect(themeFade(a, at(7, 0), null, 'daylight')).toBeNull();
  });
  it('does not blend when it is off, switched by hand, or kept dark for focus', () => {
    expect(themeFade({ ...a, fade: false }, at(6, 45), null, 'daylight')).toBeNull();
    expect(themeFade(a, at(6, 45), null, 'daylight', 'day')).toBeNull();
    expect(themeFade(a, at(6, 45), null, 'midnight')).toBeNull();
    expect(themeFade({ ...a, mode: 'light' }, at(6, 45), null, 'daylight')).toBeNull();
  });
});
