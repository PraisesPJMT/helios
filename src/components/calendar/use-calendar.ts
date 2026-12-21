import { useEffect, useMemo } from 'react';
import { alarmList, alarmOccurrences } from '@/lib/alarms';
import { type Calendar, calendarList, eventList, feedList, type Occurrence, toOccurrence } from '@/lib/calendar';
import { refreshFeeds } from '@/lib/feeds';

const CHECK_EVERY = 5 * 60_000;

/** The calendars, and every event in the ones that are shown, with alarms that ring once. Keeps calendar addresses up to date while in use. */
export function useCalendar(): { calendars: Calendar[]; events: Occurrence[] } {
  const { items: calendars } = calendarList.use();
  const { items: own } = eventList.use();
  const { items: feeds } = feedList.use();
  const { items: alarms } = alarmList.use();

  useEffect(() => {
    if (!calendars || !feeds) return;
    const refresh = () => void refreshFeeds(calendars, feeds);
    refresh();
    const timer = setInterval(refresh, CHECK_EVERY);
    return () => clearInterval(timer);
  }, [calendars, feeds]);

  return useMemo(() => {
    const shown = new Set(calendars?.filter((c) => c.shown).map((c) => c.id));
    const all = [...(own ?? []).map(toOccurrence), ...(feeds ?? []).flatMap((f) => f.events)];
    return { calendars: calendars ?? [], events: [...all.filter((e) => shown.has(e.calendar)), ...alarmOccurrences(alarms ?? [])] };
  }, [calendars, own, feeds, alarms]);
}
