import { describe, expect, it } from 'vitest';
import {
  canJoin, type CalendarEvent, dayKey, eventsOn, eventSoon, eventTime, fromKey, monthWeeks, type Occurrence, toOccurrence, upcoming, weekNumber,
} from './calendar';
import { isDue, toFeedUrl } from './feeds';
import { readIcs } from './ics';
import { dueReminders, eventReminders, nextReminder, reminderAt } from './reminders';

const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e', calendar: 'c', title: 'Stand-up', date: '2026-12-21', start: 690, end: 705, remind: 10, saved: 0, ...over,
});
const at = (h: number, m = 0, day = 21) => new Date(2026, 11, day, h, m).getTime();

describe('months', () => {
  it('shows whole weeks, from Monday or Sunday', () => {
    const december = monthWeeks(new Date(2026, 11, 21), true);
    expect(december).toHaveLength(5);
    expect(dayKey(december[0]![0]!)).toBe('2026-11-30');
    expect(dayKey(december[4]![6]!)).toBe('2027-01-03');
    expect(dayKey(monthWeeks(new Date(2026, 11, 21), false)[0]![0]!)).toBe('2026-11-29');
    expect(monthWeeks(new Date(2027, 1, 1), true)).toHaveLength(4);
    expect(monthWeeks(new Date(2026, 7, 1), true)).toHaveLength(6);
  });
  it('numbers weeks the ISO way, whichever day they start on', () => {
    const last = (y: number, m: number, monday: boolean) => weekNumber(monthWeeks(new Date(y, m, 1), monday)[0]!);
    expect(last(2027, 0, true)).toBe(53);
    expect(last(2026, 0, true)).toBe(1);
    expect(last(2026, 0, false)).toBe(1);
    expect(last(2024, 11, true)).toBe(48);
  });
});

describe('events on a day', () => {
  it('turns wall-clock times into moments', () => {
    expect(toOccurrence(event())).toMatchObject({ start: at(11, 30), end: at(11, 45), allDay: false });
    expect(toOccurrence(event({ start: undefined, end: undefined }))).toMatchObject({ start: at(0), end: at(0, 0, 22), allDay: true });
  });
  it('shows an event past midnight on both days, but not one that ends at midnight', () => {
    const late = toOccurrence(event({ start: 1320, end: 60 }));
    const evening = toOccurrence(event({ start: 1320, end: 0 }));
    expect(eventsOn([late, evening], fromKey('2026-12-21'))).toHaveLength(2);
    expect(eventsOn([late, evening], fromKey('2026-12-22'))).toEqual([late]);
  });
  it('puts all-day events first, then goes by time', () => {
    const list = [event({ id: 'b' }), event({ id: 'a', start: 60, end: 90 }), event({ id: 'all', start: undefined })].map(toOccurrence);
    expect(eventsOn(list, fromKey('2026-12-21')).map((e) => e.id)).toEqual(['all', 'a', 'b']);
  });
  it('finds the next few that have not started', () => {
    const list = [540, 690, 840, 990, 1200].map((start, i) => toOccurrence(event({ id: `${i}`, start, end: start + 15 })));
    expect(upcoming(list, at(10, 42), at(18, 30), 3).map((e) => e.id)).toEqual(['1', '2', '3']);
    expect(upcoming(list, at(10, 42), at(12), 3).map((e) => e.id)).toEqual(['1']);
  });
  it('says when', () => {
    const e = toOccurrence(event());
    expect(eventTime(e, true)).toBe('11:30 to 11:45');
    expect(eventSoon(e, at(10, 42), true)).toBe('In 48 minutes');
    expect(eventSoon(e, at(11, 29), true)).toBe('In 1 minute');
    expect(eventSoon(e, at(11, 40), true)).toBe('Now, until 11:45');
    expect(eventSoon(e, at(8), false)).toBe('11:30 am to 11:45 am');
  });
});

describe('reminders', () => {
  it('count back from the start, or from 9 for an all-day event', () => {
    expect(reminderAt(event())).toBe(at(11, 20));
    expect(reminderAt(event({ start: undefined, end: undefined, remind: 60 }))).toBe(at(8));
    expect(reminderAt(event({ remind: null }))).toBeNull();
  });
  it('waits for the nearest one, skipping hidden calendars', () => {
    const events = [event(), event({ id: 'soon', calendar: 'hidden', start: 660 })];
    const calendars = [{ id: 'c', name: 'C', kind: 'helios' as const, shown: true }, { id: 'hidden', name: 'H', kind: 'helios' as const, shown: false }];
    expect(nextReminder(eventReminders(events, calendars), at(10))).toBe(at(11, 20));
    expect(nextReminder(eventReminders(events, undefined), at(10))).toBe(at(10, 50));
    expect(nextReminder(eventReminders(events, calendars), at(12))).toBeNull();
  });
  it('shows each once, and late only while the event lasts', () => {
    const due = (last: number, now: number, e = event()) => dueReminders(eventReminders([e], undefined), last, now).length;
    expect(due(at(10), at(11, 20))).toBe(1);
    expect(due(at(11, 20), at(11, 21))).toBe(0);
    expect(due(at(10), at(11, 40))).toBe(1);
    expect(due(at(10), at(13))).toBe(0);
    expect(due(at(10), at(11, 26), event({ saved: at(11, 25) }))).toBe(0);
  });
});

const file = (...events: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:test', 'X-WR-CALNAME:Holidays', ...events.map((e) => `BEGIN:VEVENT\n${e}\nEND:VEVENT`), 'END:VCALENDAR']
    .join('\n').replaceAll('\n', '\r\n');
const read = (...events: string[]) => readIcs(file(...events), 'c', new Date(2026, 0, 1), new Date(2027, 11, 31)).events;
const starts = (events: Occurrence[]) => events.map((e) => new Date(e.start).toISOString().slice(0, 16)).sort();

describe('calendar addresses', () => {
  it('reads all-day events and the name', () => {
    const { name, events } = readIcs(file('UID:1\nSUMMARY:Christmas Day\nDTSTART;VALUE=DATE:20261225\nDTEND;VALUE=DATE:20261226'), 'c', new Date(2026, 0, 1), new Date(2027, 0, 1));
    expect(name).toBe('Holidays');
    expect(events).toMatchObject([{ title: 'Christmas Day', allDay: true, start: at(0, 0, 25), end: at(0, 0, 26) }]);
  });
  it('works out repeats, with one left out, one moved and one cancelled', () => {
    const events = read(
      'UID:1\nSUMMARY:Weekly\nDTSTART:20261201T090000Z\nDTEND:20261201T100000Z\nRRULE:FREQ=WEEKLY;COUNT=5\nEXDATE:20261208T090000Z',
      'UID:1\nSUMMARY:Moved\nRECURRENCE-ID:20261215T090000Z\nDTSTART:20261216T110000Z\nDTEND:20261216T120000Z',
      'UID:1\nRECURRENCE-ID:20261222T090000Z\nDTSTART:20261222T090000Z\nSTATUS:CANCELLED',
    );
    expect(starts(events)).toEqual(['2026-12-01T09:00', '2026-12-16T11:00', '2026-12-29T09:00']);
    expect(events.find((e) => e.title === 'Moved')).toBeDefined();
    expect(new Set(events.map((e) => e.id)).size).toBe(3);
  });
  it('keeps the wall-clock time of a repeat across a clock change', () => {
    const zone = 'BEGIN:VTIMEZONE\nTZID:Test/Zone\nBEGIN:STANDARD\nDTSTART:20251025T030000\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\nTZOFFSETFROM:+0200\nTZOFFSETTO:+0100\nEND:STANDARD\nBEGIN:DAYLIGHT\nDTSTART:20250330T020000\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\nTZOFFSETFROM:+0100\nTZOFFSETTO:+0200\nEND:DAYLIGHT\nEND:VTIMEZONE';
    const text = file('UID:1\nSUMMARY:A\nDTSTART;TZID=Test/Zone:20261020T090000\nDURATION:PT30M\nRRULE:FREQ=WEEKLY;COUNT=2').replace('BEGIN:VEVENT', `${zone.replaceAll('\n', '\r\n')}\r\nBEGIN:VEVENT`);
    expect(starts(readIcs(text, 'c', new Date(2026, 0, 1), new Date(2027, 0, 1)).events)).toEqual(['2026-10-20T07:00', '2026-10-27T08:00']);
  });
  it('stops at the end of the range, however long a rule runs', () => {
    // The range ends as 31 December 2027 begins.
    expect(read('UID:1\nSUMMARY:Daily\nDTSTART:20100101T090000Z\nRRULE:FREQ=DAILY')).toHaveLength(729);
  });
  it('refuses anything that is not a calendar', () => {
    expect(() => readIcs('<!doctype html><p>Sign in', 'c', new Date(), new Date())).toThrow();
  });
  it('reads webcal links', () => {
    expect(toFeedUrl('webcal://calendars.example.com/ng.ics')).toBe('https://calendars.example.com/ng.ics');
    expect(toFeedUrl('ng')).toBeNull();
  });
  it('reads again after an hour, or 15 minutes after a failure', () => {
    const url = 'https://a.com/b.ics';
    const [now, minute] = [at(12), 60_000];
    const feed = (fetched: number, tried = fetched) => ({ id: 'c', url, events: [], fetched, tried });
    expect(isDue(undefined, url, now)).toBe(true);
    expect(isDue(feed(now - 59 * minute), url, now)).toBe(false);
    expect(isDue(feed(now - 60 * minute), url, now)).toBe(true);
    expect(isDue(feed(0, now - 14 * minute), url, now)).toBe(false);
    expect(isDue(feed(0, now - 15 * minute), url, now)).toBe(true);
    expect(isDue(feed(now), 'https://a.com/c.ics', now)).toBe(true);
  });
});

describe('meeting links', () => {
  it('finds a meeting in a calendar file, and leaves other addresses', () => {
    const [meet] = read('UID:m\nSUMMARY:Stand-up\nDTSTART:20261221T090000Z\nDTEND:20261221T091500Z\nX-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij');
    expect(meet!.link).toBe('https://meet.google.com/abc-defg-hij');
    const [zoom] = read('UID:z\nSUMMARY:Review\nDTSTART:20261221T100000Z\nDTEND:20261221T110000Z\nDESCRIPTION:Notes at https://example.com/doc\\nJoin: https://acme.zoom.us/j/123?pwd=x.');
    expect(zoom!.link).toBe('https://acme.zoom.us/j/123?pwd=x');
    const [plain] = read('UID:p\nSUMMARY:Lunch\nDTSTART:20261221T120000Z\nDTEND:20261221T130000Z\nLOCATION:https://maps.example.com/cafe');
    expect(plain).not.toHaveProperty('link');
  });

  it('keeps a Helios event link, and offers Join from 15 minutes before until it ends', () => {
    const event = toOccurrence({ id: 'e', calendar: 'personal', title: 'Stand-up', date: '2026-12-21', start: 600, end: 615, remind: 5, link: 'https://meet.google.com/x', saved: 0 });
    expect(event.link).toBe('https://meet.google.com/x');
    const at = (h: number, m: number) => new Date(2026, 11, 21, h, m).getTime();
    expect(canJoin(event, at(9, 44))).toBe(false);
    expect(canJoin(event, at(9, 45))).toBe(true);
    expect(canJoin(event, at(10, 14))).toBe(true);
    expect(canJoin(event, at(10, 15))).toBe(false);
    expect(canJoin({ ...event, link: undefined }, at(10, 0))).toBe(false);
  });

  it('stays on the page with Join when its reminder comes, without a sound', () => {
    const event = { id: 'e', calendar: 'personal', title: 'Stand-up', date: '2026-12-21', start: 600, end: 615, remind: 5, saved: 0 };
    const [plain] = eventReminders([event], undefined);
    expect(plain).not.toHaveProperty('ring');
    const [meeting] = eventReminders([{ ...event, link: 'https://meet.google.com/x' }], undefined);
    expect(meeting).toMatchObject({ link: 'https://meet.google.com/x', ring: { sound: 'silent', stays: true } });
  });
});
