import { type Item, insertAt, remove } from './list';
import { createList } from './list-store';
import { createStore } from './store';
import { formatMinutes } from './time';
import { showToast } from './toast';

export interface Calendar extends Item {
  name: string;
  /** Events in a Helios calendar can be changed. An address is only read. */
  kind: 'helios' | 'ics';
  url?: string;
  shown: boolean;
}

/** An event made in Helios. Its times are what the clock on the wall says, wherever the computer is. */
export interface CalendarEvent extends Item {
  calendar: string;
  title: string;
  /** "2026-12-21" */
  date: string;
  /** Minutes after midnight. Left out for an all-day event. */
  start?: number;
  /** At or before the start means the next day. */
  end?: number;
  /** Minutes before the start, or null for never. */
  remind: number | null;
  /** A meeting to join, such as a Google Meet or Zoom link. */
  link?: string;
  /** When it was last saved, so a reminder that had already passed is not shown late. */
  saved: number;
}

/** One event on one occasion, ready to show. */
export interface Occurrence extends Item {
  calendar: string;
  title: string;
  /** Milliseconds, as in Date.now(). An all-day event runs from midnight to midnight. */
  start: number;
  end: number;
  allDay: boolean;
  link?: string;
}

/** The last good copy of a calendar address, already worked out into occasions. */
export interface Feed extends Item {
  url: string;
  events: Occurrence[];
  /** When it was last read, and last tried. */
  fetched: number;
  tried: number;
}

export const CALENDAR_STYLES = { classic: 'Classic', minimal: 'Minimal', grid: 'Grid', heat: 'Heat' };
export type CalendarStyle = keyof typeof CALENDAR_STYLES;
export const ON_HOME = { always: 'Always on', hover: 'On hover', off: 'Off' };

export interface CalendarOptions {
  home: keyof typeof ON_HOME;
  style: CalendarStyle;
  monday: boolean;
  weekNumbers: boolean;
  onArc: boolean;
}

export const calendarOptions = createStore<CalendarOptions>('helios:calendar', {
  home: 'hover',
  style: 'classic',
  monday: true,
  weekNumbers: false,
  onArc: true,
});

export const FIRST_CALENDAR: Calendar = { id: 'personal', name: 'Personal', kind: 'helios', shown: true };
export const calendarList = createList<Calendar>('calendars', [FIRST_CALENDAR]);
export const eventList = createList<CalendarEvent>('events', []);
export const feedList = createList<Feed>('feeds', []);

/** Removes a calendar with everything in it. Undo brings all of it back. */
export function removeCalendar(items: Calendar[], calendar: Calendar) {
  const index = items.findIndex((c) => c.id === calendar.id);
  const events = eventList.get().filter((e) => e.calendar === calendar.id);
  const feeds = feedList.get().filter((f) => f.id === calendar.id);
  const eventIds = events.map((e) => e.id);
  calendarList.update((all) => remove(all, calendar.id));
  eventList.update((all) => remove(all, ...eventIds));
  feedList.update((all) => remove(all, calendar.id));
  showToast(`${calendar.name} removed`, () => {
    calendarList.update((all) => insertAt(all, calendar, index));
    eventList.update((all) => [...remove(all, ...eventIds), ...events]);
    feedList.update((all) => [...remove(all, calendar.id), ...feeds]);
  });
}

// ---- Days

const two = (n: number) => String(n).padStart(2, '0');

export const dayKey = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

export function fromKey(key: string): Date {
  const [y = 0, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** By the calendar, not by 24 hours, so it is right when the clocks change. */
export const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
export const addMonths = (d: Date, months: number) => new Date(d.getFullYear(), d.getMonth() + months, 1);

/** The weeks a month touches, each with seven days. */
export function monthWeeks(month: Date, monday: boolean): Date[][] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const before = (first.getDay() + (monday ? 6 : 0)) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((before + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(first, week * 7 + day - before)),
  );
}

/** The ISO week number: the week belongs to the year its Thursday is in. */
export function weekNumber(week: Date[]): number {
  const thursday = week.find((d) => d.getDay() === 4)!;
  const dayOfYear = Math.round((startOfDay(thursday).getTime() - new Date(thursday.getFullYear(), 0, 1).getTime()) / 86_400_000);
  return Math.floor(dayOfYear / 7) + 1;
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
];
export const weekdays = (monday: boolean) => (monday ? [...WEEKDAYS.slice(1), WEEKDAYS[0]!] : WEEKDAYS);
export const monthName = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const dayName = (d: Date) => `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

// ---- Events

export function toOccurrence({ id, calendar, title, date, start, end, link }: CalendarEvent): Occurrence {
  const day = fromKey(date);
  const at = (minutes: number, days = 0) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, 0, minutes).getTime();
  const extra = link ? { link } : {};
  if (start === undefined) return { id, calendar, title, start: at(0), end: at(0, 1), allDay: true, ...extra };
  const until = end ?? start + 60;
  return { id, calendar, title, start: at(start), end: at(until, until <= start ? 1 : 0), allDay: false, ...extra };
}

/** Join shows from this long before a meeting until it ends. */
export const JOIN_BEFORE = 15 * 60_000;
export const canJoin = (event: Occurrence, now: number) => !!event.link && !event.allDay && now >= event.start - JOIN_BEFORE && now < event.end;

const inOrder = (a: Occurrence, b: Occurrence) => Number(b.allDay) - Number(a.allDay) || a.start - b.start || a.title.localeCompare(b.title);

/** Everything that happens on a day, including what started before it. All-day events come first. */
export function eventsOn(all: Occurrence[], day: Date): Occurrence[] {
  const from = startOfDay(day).getTime();
  const to = addDays(day, 1).getTime();
  return all.filter((e) => e.start < to && (e.end > from || e.start >= from)).sort(inOrder);
}

/** The next few timed events after now, up to a moment. */
export const upcoming = (all: Occurrence[], from: number, to: number, count: number) =>
  all.filter((e) => !e.allDay && e.start > from && e.start <= to).sort(inOrder).slice(0, count);

const clockTime = (ms: number, hour24: boolean) => {
  const d = new Date(ms);
  return formatMinutes(d.getHours() * 60 + d.getMinutes(), hour24);
};

/** "11:30 to 11:45", or "All day". */
export const eventTime = ({ start, end, allDay }: Occurrence, hour24: boolean) =>
  allDay ? 'All day' : end === start ? clockTime(start, hour24) : `${clockTime(start, hour24)} to ${clockTime(end, hour24)}`;

/** "In 48 minutes" for the coming hour, "Now, until 15:00" while it lasts, otherwise the times. */
export function eventSoon(event: Occurrence, now: number, hour24: boolean): string {
  if (event.allDay) return 'All day';
  const minutes = Math.ceil((event.start - now) / 60_000);
  if (minutes > 0 && minutes <= 60) return `In ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  if (minutes <= 0 && event.end > now) return `Now, until ${clockTime(event.end, hour24)}`;
  return eventTime(event, hour24);
}
