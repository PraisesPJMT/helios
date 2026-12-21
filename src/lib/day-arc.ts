import type { ArcStyle } from './clock';

// Every style is drawn in the same 1000 x 360 frame, so any of them fits any clock face.
// `progress` runs from 0 at sunrise to 1 at sunset by day, then from sunset to sunrise by night.

export interface Point {
  x: number;
  y: number;
}

const onEllipse = (rx: number, ry: number, cy: number, angle: number): Point => ({
  x: 500 - rx * Math.cos(angle),
  y: cy - ry * Math.sin(angle),
});

/** Where the sun or moon sits. */
export function sunPoint(style: ArcStyle, progress: number, sunUp: boolean): Point {
  const angle = Math.PI * progress;
  switch (style) {
    case 'arc':
    case 'band':
    case 'hours':
      return onEllipse(400, 290, 330, angle);
    case 'line':
      return { x: 100 + 800 * progress, y: 318 };
    case 'loop':
      // The night carries on round the bottom, from right to left.
      return onEllipse(420, 150, 185, sunUp ? angle : angle + Math.PI);
    case 'wave': {
      // Sunrise and sunset are always on the horizon, however long the day is, so the curve
      // stays clear of the clock. Midnight is at both edges.
      const height = 140 * Math.sin(angle) ** 0.75;
      return sunUp
        ? { x: 250 + 500 * progress, y: 185 - height }
        : { x: (750 + 500 * progress) % 1000, y: 185 + height };
    }
  }
}

const STEPS = 60;

/** The part of the sun's path between two moments, as SVG path data. */
export function sunPath(style: ArcStyle, from: number, to: number, sunUp: boolean): string {
  // The wave leaves on the right at midnight and comes back on the left.
  if (style === 'wave' && !sunUp && from < 0.5 && to >= 0.5) {
    return `${sunPath(style, from, 0.4999, sunUp)} ${sunPath(style, 0.5, to, sunUp)}`;
  }
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const { x, y } = sunPoint(style, from + ((to - from) * i) / STEPS, sunUp);
    return `${i ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
}

export interface Mark {
  /** Minutes after midnight. Past 1440 when the span crosses midnight. */
  time: number;
  progress: number;
  from: Point;
  to: Point;
}

/** A mark for every quarter of an hour on the clock, longer on the hour, pointing into the arc. */
export function hourMarks(start: number, length: number): Mark[] {
  const marks: Mark[] = [];
  for (let time = Math.ceil(start / 15) * 15; time <= start + length; time += 15) {
    const progress = (time - start) / length;
    const from = sunPoint('hours', progress, true);
    const nx = (500 - from.x) / 400 ** 2;
    const ny = (330 - from.y) / 290 ** 2;
    const size = (time % 60 === 0 ? 24 : 12) / Math.hypot(nx, ny);
    marks.push({ time, progress, from, to: { x: from.x + nx * size, y: from.y + ny * size } });
  }
  return marks;
}

export interface ArcEvent {
  text: string;
  /** Where on the arc, as for the sun. */
  progress: number;
}

export interface ArcMark extends Point {
  text: string;
  /** Left out when it would run into another label. The marker stays. */
  label?: Point & { anchor: 'start' | 'middle' | 'end' };
}

/** Places events on the arc, with each label on the outside of the curve, away from the clock. */
export function eventMarks(style: ArcStyle, events: ArcEvent[], sunUp: boolean): ArcMark[] {
  const taken: { left: number; right: number; y: number }[] = [];
  return events.map(({ text, progress }) => {
    const { x, y } = sunPoint(style, progress, sunUp);
    const below = !sunUp && (style === 'wave' || style === 'loop');
    // The wave is narrow, so a label above the top would run into the sun. It goes beside the marker,
    // and higher near the top, to leave room for the next one.
    const [left, right] = style === 'wave' ? [450, 450] : [400, 560];
    const side = x < left ? 'end' : x > right ? 'start' : 'middle';
    const label: ArcMark['label'] =
      style === 'line'
        ? { x, y: y + 36, anchor: 'middle' }
        : side === 'middle'
          ? { x, y: below ? y + 28 : y - 17, anchor: side }
          : { x: x + (side === 'start' ? 14 : -14), y: below ? y + 18 : y - (style === 'wave' && y < 50 ? 25 : 7), anchor: side };
    // About 7 units a letter at this size.
    const width = text.length * 7;
    const from = label.x - (label.anchor === 'end' ? width : label.anchor === 'middle' ? width / 2 : 0);
    const box = { left: from, right: from + width, y: label.y };
    if (taken.some((t) => box.left < t.right + 10 && box.right > t.left - 10 && Math.abs(box.y - t.y) < 18)) return { x, y, text };
    taken.push(box);
    return { x, y, text, label };
  });
}
