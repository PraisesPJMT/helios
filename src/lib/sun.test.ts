import { describe, expect, it } from 'vitest';
import { sunTimes } from './sun';

const near = (d: Date, iso: string) => Math.abs(d.getTime() - Date.parse(iso)) / 60_000;

describe('sunTimes', () => {
  // Published times: London 08:04 and 15:53 UTC, Sydney 05:41 and 20:05 (UTC+11).
  it.each([
    ['London', 51.5, -0.1, '2026-12-21T08:04Z', '2026-12-21T15:53Z'],
    ['Sydney', -33.9, 151.2, '2026-12-20T18:41Z', '2026-12-21T09:05Z'],
  ])('matches published times for %s', (_, lat, lon, rise, set) => {
    const sun = sunTimes(new Date(2026, 11, 21), lat, lon);
    if (typeof sun === 'string') throw new Error('expected times');
    expect(near(sun.rise, rise)).toBeLessThan(3);
    expect(near(sun.set, set)).toBeLessThan(3);
  });

  it('knows when the sun stays up or down', () => {
    expect(sunTimes(new Date(2026, 5, 21), 78.2, 15.6)).toBe('up');
    expect(sunTimes(new Date(2026, 11, 21), 78.2, 15.6)).toBe('down');
  });
});
