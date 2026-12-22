import { useSearch } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { useState } from 'react';
import {
  addDays, addMonths, calendarList, calendarOptions, type CalendarEvent, dayKey, dayName, eventList, eventsOn, eventTime, feedList, fromKey, MONTHS,
  monthName, monthWeeks, type Occurrence, WEEKDAYS, weekdays, weekNumber,
} from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { announce, carried, carries, dragProps } from '@/lib/drag';
import { showToast } from '@/lib/toast';
import { isStale } from '@/lib/feeds';
import { replace } from '@/lib/list';
import { useNow } from '@/lib/use-now';
import { AppRail } from '../AppRail';
import { Button, Card, SettingRow } from '../ui/controls';
import { StorageProblem } from '../ui/ListManager';
import { EventDialog } from './EventDialog';
import { EventRow } from './EventRow';
import { useCalendar } from './use-calendar';

type Editing = { event?: CalendarEvent; day: Date };

export function CalendarPage() {
  const now = useNow();
  const options = calendarOptions.use();
  const { hour24 } = clockStore.use();
  const { calendars, events } = useCalendar();
  const { failed, items: own = [] } = eventList.use();
  const { items: feeds = [] } = feedList.use();

  const { day: askedDay } = useSearch({ from: '/calendar' });
  const asked = askedDay ? fromKey(askedDay) : null;

  // Null follows the real date, so a tab left open overnight is still right.
  const [shownMonth, setMonth] = useState<Date | null>(asked);
  const [shownDay, setDay] = useState<Date | null>(asked);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<string | null>(null);

  const month = shownMonth ?? now;
  const day = shownDay ?? now;
  const isToday = dayKey(day) === dayKey(now);
  const weeks = monthWeeks(month, options.monday);
  const fits = weeks.length > 5 ? 2 : 3;
  const dayEvents = eventsOn(events, day);

  const go = (months: number) => setMonth(addMonths(month, months));
  const edit = (id: string) => {
    const event = own.find((e) => e.id === id);
    if (event) setEditing({ event, day });
  };

  /** Moves one of your events to another day, keeping its times, with Undo. */
  const moveEvent = (id: string, to: Date) => {
    const event = own.find((e) => e.id === id);
    const date = dayKey(to);
    if (!event || event.date === date) return;
    eventList.update((all) => replace(all, { ...event, date, saved: Date.now() }));
    setAdded(id);
    announce(`${event.title} moved to ${dayName(to)}`);
    showToast(`${event.title} moved to ${dayName(to)}`, () => eventList.update((all) => replace(all, event)));
  };
  // Alt with an arrow moves an event a day, or a week, as dragging it does.
  const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

  const chip = (event: Occurrence, today: boolean) => {
    const look = today
      ? 'bg-accent text-accent-contrast border-transparent'
      : event.id === added
        ? 'bg-accent-soft border-accent text-accent'
        : 'bg-inset text-secondary border-transparent';
    const className = `block w-full truncate rounded-[6px] border px-1.5 py-0.5 text-left text-[13px]/[1.4] font-medium ${look}`;
    const title = `${event.title}, ${eventTime(event, hour24)}`;
    // Events from a calendar address can only be read.
    return own.some((e) => e.id === event.id) ? (
      <button
        key={event.id}
        type="button"
        title={title}
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown"
        onClick={() => edit(event.id)}
        onKeyDown={(e) => {
          const step = e.altKey ? STEPS[e.key] : undefined;
          if (step === undefined) return;
          e.preventDefault();
          moveEvent(event.id, addDays(fromKey(own.find((o) => o.id === event.id)!.date), step));
        }}
        {...dragProps('event', event.id)}
        className={`${className} cursor-grab transition-[background-color,translate] hover:-translate-y-px active:cursor-grabbing`}
      >
        {event.title}
      </button>
    ) : (
      <span key={event.id} title={title} className={className}>{event.title}</span>
    );
  };

  return (
    <div className="flex h-dvh">
      <AppRail />
      <main className="min-w-0 flex-1 overflow-y-auto px-10 py-8">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-5">
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-3">
            <h1 aria-live="polite" className="font-display text-[44px]/[1.1] font-medium tracking-[-0.02em]">{monthName(month)}</h1>
            <div className="flex items-center gap-2.5">
              <button type="button" aria-label="Previous month" title="Previous month" onClick={() => go(-1)} className={ARROW}>
                <ChevronLeft size={20} />
              </button>
              <button type="button" aria-label="Next month" title="Next month" onClick={() => go(1)} className={ARROW}>
                <ChevronRight size={20} />
              </button>
              <Button
                onClick={() => {
                  setMonth(null);
                  setDay(null);
                }}
              >
                Today
              </Button>
              <Button look="primary" onClick={() => setEditing({ day })}>New event</Button>
            </div>
          </div>
          {failed && <StorageProblem onRetry={eventList.retry} />}

          <div className="grid items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_316px]">
            <div
              className="bg-surface border-subtle rounded-card grid overflow-hidden border"
              style={{ gridTemplateColumns: `${options.weekNumbers ? '36px ' : ''}repeat(7, minmax(0, 1fr))` }}
            >
              {options.weekNumbers && <span />}
              {weekdays(options.monday).map((name) => (
                <span key={name} className="text-tertiary truncate p-3 text-[13px]/[1.4] font-medium">{name}</span>
              ))}
              {weeks.map((week) => [
                options.weekNumbers && (
                  <span key={`w${dayKey(week[0]!)}`} title="Week number" className="text-tertiary border-subtle border-t pt-3 text-center font-mono text-xs">
                    {weekNumber(week)}
                  </span>
                ),
                ...week.map((date, d) => {
                  const today = dayKey(date) === dayKey(now);
                  const all = eventsOn(events, date);
                  // The last line says how many more there are.
                  const shown = all.length > fits ? all.slice(0, fits - 1) : all;
                  const outside = date.getMonth() !== month.getMonth();
                  return (
                    <div
                      key={dayKey(date)}
                      onClick={(e) => e.target === e.currentTarget && setEditing({ day: date })}
                      onDragOver={(e) => {
                        if (!carries(e, 'event')) return;
                        e.preventDefault();
                        setOverDay(dayKey(date));
                      }}
                      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOverDay(null)}
                      onDrop={(e) => {
                        if (!carries(e, 'event')) return;
                        e.preventDefault();
                        setOverDay(null);
                        moveEvent(carried(e, 'event'), date);
                      }}
                      className={`border-subtle flex min-w-0 flex-col gap-[5px] border-t p-2.5 transition-colors ${d > 0 || options.weekNumbers ? 'border-l' : ''} ${
                        weeks.length > 5 ? 'h-[110px]' : 'h-[132px]'
                      } ${overDay === dayKey(date) ? 'bg-accent-soft ring-accent ring-2 ring-inset' : today ? 'bg-accent-soft' : 'hover:bg-inset/40'}`}
                    >
                      <button
                        type="button"
                        aria-label={`${dayName(date)}${today ? ', today' : ''}. New event`}
                        title="New event"
                        onClick={() => setEditing({ day: date })}
                        className={`self-start cursor-pointer text-sm/[1.4] font-medium ${today ? 'text-accent' : outside ? 'text-tertiary' : ''}`}
                      >
                        {date.getDate()}
                      </button>
                      {shown.map((event) => chip(event, today))}
                      {all.length > shown.length && (
                        <button
                          type="button"
                          aria-label={`Show all ${all.length} events on ${dayName(date)}`}
                          onClick={() => setDay(date)}
                          className="text-secondary hover:text-primary cursor-pointer self-start px-1.5 text-[13px]/[1.4] font-medium"
                        >
                          {all.length - shown.length} more
                        </button>
                      )}
                    </div>
                  );
                }),
              ])}
            </div>

            <div className="flex flex-col gap-4">
              <section aria-live="polite" className="bg-surface border-subtle rounded-card p-card gap-xs flex flex-col border">
                <div className="flex items-center justify-between">
                  <h2 className="text-base/[1.35] font-semibold">{isToday ? 'Today' : WEEKDAYS[day.getDay()]}</h2>
                  <span className="text-tertiary text-[13px]/[1.4] font-medium">
                    {day.getDate()} {MONTHS[day.getMonth()]!.slice(0, 3)}
                  </span>
                </div>
                {dayEvents.length === 0 && <p className="text-tertiary py-row text-sm/[1.4]">Nothing planned</p>}
                <ul>
                  {dayEvents.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      now={now.getTime()}
                      title={event.title}
                      time={eventTime(event, hour24)}
                      action={
                        own.some((e) => e.id === event.id) && (
                          <button
                            type="button"
                            aria-label={`Edit ${event.title}`}
                            title="Edit"
                            onClick={() => edit(event.id)}
                            className="rounded-tile text-secondary hover:text-primary grid size-[34px] shrink-0 cursor-pointer place-items-center"
                          >
                            <Pencil size={18} />
                          </button>
                        )
                      }
                    />
                  ))}
                </ul>
              </section>
              {calendars.length > 0 && (
                <Card title="Calendars">
                  {calendars.map((calendar) => (
                    <SettingRow
                      key={calendar.id}
                      title={calendar.name}
                      detail={
                        calendar.kind === 'helios'
                          ? 'Helios calendar'
                          : isStale(feeds.find((f) => f.id === calendar.id))
                            ? 'Did not answer. Showing the last copy.'
                            : '.ics address'
                      }
                      checked={calendar.shown}
                      onChange={(shown) => calendarList.update((all) => replace(all, { ...calendar, shown }))}
                    />
                  ))}
                </Card>
              )}
            </div>
          </div>
        </div>
      </main>
      {editing && (
        <EventDialog
          {...editing}
          calendars={calendars}
          onAdded={(event) => setAdded(event.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

const ARROW = 'rounded-control h-control text-secondary hover:text-primary grid w-9 cursor-pointer place-items-center';
