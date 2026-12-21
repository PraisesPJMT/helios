import { describe, expect, it } from 'vitest';
import { type Appearance, dayArc, dayTimes, DEFAULT_APPEARANCE as base, isDay } from './appearance';

const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);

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

  it('follows the computer or stays fixed', () => {
    expect(isDay({ ...base, schedule: 'system' }, at(12), true)).toBe(false);
    expect(isDay({ ...base, schedule: 'day' }, at(23), true)).toBe(true);
    expect(isDay({ ...base, schedule: 'night' }, at(12), false)).toBe(false);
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
