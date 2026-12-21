import { createStore } from './store';

export const DIGITAL_FACES = {
  classic: { name: 'Classic', detail: 'Light and large' },
  stacked: { name: 'Stacked', detail: 'Hours over minutes' },
  mono: { name: 'Mono', detail: 'With seconds' },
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
export type DigitalFace = keyof typeof DIGITAL_FACES;
export type AnalogFace = keyof typeof ANALOG_FACES;

export interface ClockSettings {
  kind: 'digital' | 'analog';
  /** Each kind remembers its own face, so switching back and forth loses nothing. */
  digital: DigitalFace;
  analog: AnalogFace;
  /** Digital: Mono, Flip and Dots only. */
  seconds: boolean;
  /** Analog: Classic, Numerals and Station only. */
  secondHand: boolean;
  smooth: boolean;
  date: boolean;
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
  hour24: true,
  dayArc: true,
  arcStyle: 'arc',
  arcTimes: true,
  arcNight: true,
  arcHideFocus: false,
};

export const clockStore = createStore('helios:clock', DEFAULT_CLOCK);
