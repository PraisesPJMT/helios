import { createStore } from './store';

export const DIGITAL_FACES = {
  classic: { name: 'Classic', detail: 'Light and large' },
  stacked: { name: 'Stacked', detail: 'Hours over minutes' },
  mono: { name: 'Mono', detail: 'Even digits' },
  flip: { name: 'Flip', detail: 'Station board' },
  words: { name: 'Words', detail: 'Reads it out' },
  dots: { name: 'Dots', detail: 'LED matrix' },
} as const;

export const ANALOG_FACES = {
  classic: { name: 'Classic', detail: 'Fine ticks' },
  minimal: { name: 'Minimal', detail: 'Two hands only' },
  numerals: { name: 'Numerals', detail: 'Easy to read' },
  station: { name: 'Station', detail: 'Bold, railway style' },
  orbit: { name: 'Orbit', detail: 'Planets for hands' },
  rings: { name: 'Rings', detail: 'Fills as time passes' },
} as const;

export const ARC_STYLES = {
  arc: { name: 'Arc', detail: 'Rises and sets' },
  band: { name: 'Band', detail: 'Fills like a gauge' },
  hours: { name: 'Hours', detail: 'A mark every 15 min' },
  wave: { name: 'Wave', detail: 'Day above, night below' },
  loop: { name: 'Loop', detail: 'All 24 hours' },
  line: { name: 'Line', detail: 'A flat timeline' },
} as const;

export type ArcStyle = keyof typeof ARC_STYLES;

/** How the date under the clock is written. Each is shown with today's date when chosen. */
export const DATE_FORMATS = {
  long: { name: 'Day and month', options: { weekday: 'long', day: 'numeric', month: 'long' } },
  full: { name: 'With the year', options: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } },
  short: { name: 'Short', options: { weekday: 'short', day: 'numeric', month: 'short' } },
  plain: { name: 'No weekday', options: { day: 'numeric', month: 'long', year: 'numeric' } },
  numeric: { name: 'Numbers', options: { day: '2-digit', month: '2-digit', year: 'numeric' } },
  iso: { name: 'ISO 8601', options: undefined },
} as const satisfies Record<string, { name: string; options: Intl.DateTimeFormatOptions | undefined }>;
export type DateFormat = keyof typeof DATE_FORMATS;

const pad2 = (n: number) => String(n).padStart(2, '0');
const formats = new Map<string, Intl.DateTimeFormat>();
/** In the computer's own language and order, except ISO, which is the same everywhere. */
export function formatDateAs(d: Date, format: DateFormat = 'long', locale?: string) {
  if (format === 'iso') return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const key = `${locale}|${format}`;
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale, DATE_FORMATS[format].options));
  return formats.get(key)!.format(d);
}

export const DATE_SIZES = { small: 'Small', medium: 'Medium', large: 'Large' } as const;
export type DateSize = keyof typeof DATE_SIZES;

/** How large the clock is on Home, with the day arc around it. */
export const CLOCK_SIZES = { smaller: 0.7, small: 0.85, medium: 1, large: 1.15, larger: 1.3 } as const;
export type ClockSize = keyof typeof CLOCK_SIZES;
export const CLOCK_SIZE_NAMES: Record<ClockSize, string> = { smaller: 'Smaller', small: 'Small', medium: 'Medium', large: 'Large', larger: 'Larger' };
export type DigitalFace = keyof typeof DIGITAL_FACES;
export type AnalogFace = keyof typeof ANALOG_FACES;

export interface ClockSettings {
  kind: 'digital' | 'analog';
  /** Each kind remembers its own face, so switching back and forth loses nothing. */
  digital: DigitalFace;
  analog: AnalogFace;
  /** Digital: every face shows seconds when on. */
  seconds: boolean;
  /** Analog: every face has a second hand, or its own way to show seconds, when on. */
  secondHand: boolean;
  smooth: boolean;
  date: boolean;
  dateFormat: DateFormat;
  dateSize: DateSize;
  size: ClockSize;
  hour24: boolean;
  dayArc: boolean;
  arcStyle: ArcStyle;
  /** Sunrise and sunset times written on the arc. */
  arcTimes: boolean;
  /** The moon travels the arc by night. When off, the arc is empty until sunrise. */
  arcNight: boolean;
  /** No arc while a focus session runs. */
  arcHideFocus: boolean;
}

export const DEFAULT_CLOCK: ClockSettings = {
  kind: 'digital',
  digital: 'classic',
  analog: 'classic',
  seconds: false,
  secondHand: true,
  smooth: false,
  date: true,
  dateFormat: 'long',
  dateSize: 'medium',
  size: 'medium',
  hour24: true,
  dayArc: true,
  arcStyle: 'arc',
  arcTimes: true,
  arcNight: true,
  arcHideFocus: false,
};

export const clockStore = createStore('helios:clock', DEFAULT_CLOCK);
