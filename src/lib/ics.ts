import ICAL from 'ical.js';
import { findMeetingLink } from './alarms';
import type { Occurrence } from './calendar';

// Loaded only when a calendar address is read, because the parser is large.

/** Stops a rule such as "every second" from running forever. */
const MOST_STEPS = 20_000;

/** Reads a calendar file into every occasion between two moments, with repeats worked out. */
export function readIcs(text: string, calendar: string, from: Date, to: Date): { name?: string; events: Occurrence[] } {
  const root = new ICAL.Component(ICAL.parse(text));
  if (root.name !== 'vcalendar') throw new Error('Not a calendar');
  ICAL.TimezoneService.reset();
  for (const zone of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(zone);

  const all = root.getAllSubcomponents('vevent').map((component) => new ICAL.Event(component));
  const masters = new Set(all.filter((e) => !e.isRecurrenceException()).map((e) => e.uid));
  const events: Occurrence[] = [];

  const push = (event: ICAL.Event, startDate: ICAL.Time, endDate: ICAL.Time) => {
    const start = startDate.toJSDate().getTime();
    const end = Math.max(start, endDate.toJSDate().getTime());
    if (event.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    if (start > to.getTime() || end < from.getTime()) return;
    const text = (name: string) => {
      const value = event.component.getFirstPropertyValue(name);
      return typeof value === 'string' ? value : undefined;
    };
    const link = findMeetingLink(text('x-google-conference'), text('url'), event.location, event.description);
    events.push({
      id: `${calendar}:${event.uid}:${start}`,
      calendar,
      title: event.summary || 'Busy',
      start,
      end,
      allDay: startDate.isDate,
      ...(link && { link }),
    });
  };

  for (const event of all) {
    if (event.isRecurrenceException()) {
      // The repeating event it changes hands these out, unless that one is missing from the file.
      if (!masters.has(event.uid)) push(event, event.startDate, event.endDate);
      continue;
    }
    if (!event.isRecurring()) {
      push(event, event.startDate, event.endDate);
      continue;
    }
    for (const other of all) if (other.isRecurrenceException() && other.uid === event.uid) event.relateException(other);
    const steps = event.iterator();
    for (let i = 0; i < MOST_STEPS; i++) {
      const next = steps.next();
      if (!next || next.toJSDate() > to) break;
      const { item, startDate, endDate } = event.getOccurrenceDetails(next);
      push(item, startDate, endDate);
    }
  }
  const name = root.getFirstPropertyValue('x-wr-calname');
  return { ...(typeof name === 'string' && name && { name }), events };
}
