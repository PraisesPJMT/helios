import { describe, expect, it } from 'vitest';
import { ARC_STYLES, type ArcStyle } from './clock';
import { eventMarks, hourMarks, sunPath, sunPoint } from './day-arc';

const styles = Object.keys(ARC_STYLES) as ArcStyle[];
const at = (style: ArcStyle, progress: number, sunUp = true) => {
  const { x, y } = sunPoint(style, progress, sunUp);
  return [Math.round(x), Math.round(y)];
};

describe('where the sun sits', () => {
  // [style, sunrise, noon, sunset]
  it.each<[ArcStyle, number[], number[], number[]]>([
    ['arc', [100, 330], [500, 40], [900, 330]],
    ['band', [100, 330], [500, 40], [900, 330]],
    ['hours', [100, 330], [500, 40], [900, 330]],
    ['wave', [250, 185], [500, 45], [750, 185]],
    ['loop', [80, 185], [500, 35], [920, 185]],
    ['line', [100, 318], [500, 318], [900, 318]],
  ])('by day, %s', (style, rise, noon, set) => {
    expect([at(style, 0), at(style, 0.5), at(style, 1)]).toEqual([rise, noon, set]);
  });

  // [style, sunset, middle of the night, sunrise]
  it.each<[ArcStyle, number[], number[], number[]]>([
    ['arc', [100, 330], [500, 40], [900, 330]],
    ['band', [100, 330], [500, 40], [900, 330]],
    ['hours', [100, 330], [500, 40], [900, 330]],
    ['wave', [750, 185], [0, 325], [250, 185]],
    ['loop', [920, 185], [500, 335], [80, 185]],
    ['line', [100, 318], [500, 318], [900, 318]],
  ])('by night, %s', (style, set, middle, rise) => {
    expect([at(style, 0, false), at(style, 0.5, false), at(style, 1, false)]).toEqual([set, middle, rise]);
  });

  it('matches the design at 10:42, with sunrise at 06:12 and sunset at 18:34', () => {
    const progress = 270 / 742;
    expect(at('arc', progress)).toEqual([334, 66]);
    expect(at('loop', progress)).toEqual([326, 49]);
    expect(at('line', progress)).toEqual([391, 318]);
  });

  it.each(styles)('%s stays inside the frame', (style) => {
    for (const sunUp of [true, false]) {
      for (let p = 0; p <= 1; p += 0.01) {
        const { x, y } = sunPoint(style, p, sunUp);
        expect(x >= 0 && x <= 1000 && y >= 0 && y <= 360).toBe(true);
      }
    }
  });
});

describe('sunPath', () => {
  it.each(styles)('%s ends exactly at the sun', (style) => {
    for (const sunUp of [true, false]) {
      const { x, y } = sunPoint(style, 0.7, sunUp);
      expect(sunPath(style, 0, 0.7, sunUp).endsWith(`L ${x.toFixed(1)} ${y.toFixed(1)}`)).toBe(true);
    }
  });

  it('breaks the wave at midnight instead of drawing back across it', () => {
    expect(sunPath('wave', 0, 1, false).match(/M/g)).toHaveLength(2);
    expect(sunPath('wave', 0, 0.4, false).match(/M/g)).toHaveLength(1);
  });
});

describe('hourMarks', () => {
  const length = (m: ReturnType<typeof hourMarks>[number]) => Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y);

  it('follows the clock, not the sunrise', () => {
    const marks = hourMarks(372, 742);
    expect(marks).toHaveLength(50);
    expect(marks[0]!.time).toBe(375);
    expect(length(marks[0]!)).toBeCloseTo(12);
    expect(marks[3]!.time).toBe(420);
    expect(length(marks[3]!)).toBeCloseTo(24);
  });

  it('carries on past midnight', () => {
    expect(hourMarks(1110, 720).at(-1)).toMatchObject({ time: 1830, progress: 1 });
  });
});

describe('events on the arc', () => {
  const day = [{ text: '11:30  Stand-up', progress: 0.42 }, { text: '14:00  Design review', progress: 0.63 }, { text: '16:30  Alarm', progress: 0.84 }];

  it('puts each marker where the sun will be at that time', () => {
    for (const style of styles) {
      eventMarks(style, day, true).forEach((mark, i) => expect(mark).toMatchObject(sunPoint(style, day[i]!.progress, true)));
    }
  });
  it('keeps labels off the clock, on the outside of the curve', () => {
    for (const style of styles) {
      for (const sunUp of [true, false]) {
        for (const { x, y, label } of eventMarks(style, day, sunUp)) {
          if (!label) continue;
          const below = style === 'line' || (!sunUp && (style === 'wave' || style === 'loop'));
          expect(below ? label.y > y : label.y < y).toBe(true);
          if (label.anchor !== 'middle') expect(label.x < x).toBe(label.anchor === 'end');
        }
      }
    }
  });
  it('drops a label that would cover another, but keeps its marker', () => {
    const marks = eventMarks('arc', [{ text: '12:00  Lunch', progress: 0.5 }, { text: '12:05  Call', progress: 0.51 }], true);
    expect(marks.map((m) => !!m.label)).toEqual([true, false]);
  });
});
