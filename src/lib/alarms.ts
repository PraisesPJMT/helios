import { addDays, dayKey, type Occurrence, startOfDay, WEEKDAYS } from './calendar';
import { type Item, insertAt, remove } from './list';
import { createList } from './list-store';
import type { Sound } from './sounds';
import { nameFromUrl } from './links';
import { formatMinutes } from './time';
import { showToast } from './toast';

export interface Alarm extends Item {
  name: string;
  /** Minutes after midnight. */
  time: number;
  /** Rings again this often, until another time. */
  every?: { minutes: number; until: number };
  /** Weekdays it rings on, Sunday being 0. Empty means once, on `date`. */
  days: number[];
  /** "2026-12-21" */
  date?: string;
  sound: Sound;
  onArc: boolean;
  on: boolean;
  /** Rings this many minutes before something starts, such as a meeting. Left out for on time. */
  early?: number;
  /** A meeting's address, opened by "Join" on the ringing card. */
  link?: string;
  /** When it was last saved, so a time that had already passed does not ring late. */
  saved: number;
}

export const alarmList = createList<Alarm>('alarms', []);

/** An alarm or countdown that is ringing now, or snoozed. Written by the background worker. */
export interface Ringing extends Item {
  title: string;
  message: string;
  /** A meeting to join. */
  link?: string;
  sound: Sound;
  /** When it began to ring. */
  at: number;
  /** Snoozed until then. */
  until?: number;
}
export const ringingList = createList<Ringing>('ringing', []);

/** Every time an alarm rings after one moment and up to another. */
export function ringsBetween(alarm: Alarm, from: number, to: number): number[] {
  if (!alarm.on) return [];
  const { time, every, days, date } = alarm;
  // An end at or before the start means the next day.
  const last = every ? (every.until > time ? every.until : every.until + 1440) : time;
  const found: number[] = [];
  // Begins a day early, for one that goes on past midnight.
  for (let day = addDays(new Date(from), -1); day.getTime() <= to; day = addDays(day, 1)) {
    if (days.length > 0 ? !days.includes(day.getDay()) : dayKey(day) !== date) continue;
    for (let at = time; at <= last; at += every?.minutes ?? Infinity) {
      const ring = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, at).getTime();
      if (ring > from && ring <= to) found.push(ring);
    }
  }
  return found;
}

const WEEK = 8 * 86_400_000;

export const nextRing = (alarm: Alarm, now: number): number | undefined =>
  ringsBetween(alarm, now, now + WEEK)[0];

/** The day an alarm that rings once should do so: today, or tomorrow if it is too late for that. */
export function onceDate({ time, every }: Pick<Alarm, 'time' | 'every'>, now: Date): string {
  const today = dayKey(now);
  const later = ringsBetween({ time, every, days: [], date: today, on: true } as unknown as Alarm, now.getTime(), startOfDay(addDays(now, 2)).getTime());
  return later.length > 0 ? today : dayKey(addDays(now, 1));
}

/** On, and with something still to ring for. One that rang once is off again. */
export const isOn = (alarm: Alarm, now: number) => nextRing(alarm, now) !== undefined;

// ---- Words

export const alarmTitle = ({ name, time, every }: Alarm, hour24: boolean) =>
  every ? name || 'Alarm' : `${name || 'Alarm'}, ${formatMinutes(time, hour24)}`;

function daysText({ days, date }: Pick<Alarm, 'days' | 'date'>, on: boolean, now: Date): string {
  if (days.length === 0) return !on ? 'Once' : date === dayKey(now) ? 'Today only' : 'Tomorrow only';
  if (days.length === 7) return 'Every day';
  const weekend = [0, 6].filter((d) => days.includes(d)).length;
  if (days.length === 5 && weekend === 0) return 'Weekdays';
  if (days.length === 2 && weekend === 2) return 'Weekends';
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d)).map((d) => WEEKDAYS[d]!.slice(0, 3)).join(', ');
}

/** "Weekdays", or "Every 90 minutes, 09:00 to 18:00". */
export function alarmDetail(alarm: Alarm, now: Date, hour24: boolean): string {
  const days = daysText(alarm, isOn(alarm, now.getTime()), now);
  if (!alarm.every) return alarm.early ? `${days}, ${earlyText(alarm.early)}` : days;
  const { minutes, until } = alarm.every;
  const span = `Every ${minutes} minutes, ${formatMinutes(alarm.time, hour24)} to ${formatMinutes(until, hour24)}`;
  return alarm.days.length === 7 ? span : `${span}, ${/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(days) ? days : days.toLowerCase()}`;
}

export const EARLY = [0, 5, 10, 15] as const;
export const earlyText = (minutes: number) => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} early`;
/** What a ringing alarm says: "Stand-up starts in 5 minutes" when it rings early. */
export const ringTitle = ({ name, early }: Pick<Alarm, 'name' | 'early'>) =>
  early ? `${name || 'It'} starts in ${early} ${early === 1 ? 'minute' : 'minutes'}` : name || 'Alarm';

const MEETINGS: [RegExp, string][] = [[/(^|\.)meet\.google\.com$/, 'Meet'], [/(^|\.)zoom\.us$/, 'Zoom'], [/(^|\.)teams\.(microsoft|live)\.com$/, 'Teams']];
/** "Meet" for a Google Meet link, else the site's name. */
export function meetingName(link: string): string {
  try {
    const host = new URL(link).hostname;
    return MEETINGS.find(([re]) => re.test(host))?.[1] ?? nameFromUrl(link);
  } catch {
    return 'Meeting';
  }
}

/**
 * The first meeting link in some text, such as a calendar file's location or description, which is
 * where Google, Zoom and Teams put theirs. Other addresses are left alone.
 */
export function findMeetingLink(...texts: (string | undefined)[]): string | undefined {
  for (const text of texts) {
    for (const [found] of (text ?? '').matchAll(/https:\/\/[^\s<>"')\]]+/g)) {
      try {
        const host = new URL(found).hostname;
        if (MEETINGS.some(([re]) => re.test(host))) return found.replace(/[.,;]+$/, '');
      } catch {
        // Not an address after all.
      }
    }
  }
  return undefined;
}

// ---- In the calendar

/** Alarms that ring once also show in the calendar. The rest would fill every day. */
export const ALARM_CALENDAR = 'alarms';
export const alarmOccurrences = (alarms: Alarm[]): Occurrence[] =>
  alarms.flatMap((alarm) => {
    if (!alarm.on || alarm.days.length > 0 || !alarm.date || alarm.every) return [];
    const [y = 0, m = 1, d = 1] = alarm.date.split('-').map(Number);
    const at = new Date(y, m - 1, d, 0, alarm.time).getTime();
    return [{ id: `alarm:${alarm.id}`, calendar: ALARM_CALENDAR, title: alarm.name ? `Alarm: ${alarm.name}` : 'Alarm', start: at, end: at, allDay: false }];
  });

// ---- Changing

export function removeAlarm(alarm: Alarm) {
  const index = alarmList.get().findIndex((a) => a.id === alarm.id);
  alarmList.update((all) => remove(all, alarm.id));
  showToast(`${alarm.name || 'Alarm'} removed`, () => alarmList.update((all) => insertAt(all, alarm, index)));
}
