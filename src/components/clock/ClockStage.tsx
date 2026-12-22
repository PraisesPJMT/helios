import type { ReactNode } from 'react';
import { ALARM_CALENDAR, alarmList, ringsBetween } from '@/lib/alarms';
import { calendarOptions, type Occurrence, upcoming } from '@/lib/calendar';
import { appearanceStore, dayArc, dayTimes, placeStore } from '@/lib/appearance';
import type { ArcStyle, ClockSettings } from '@/lib/clock';
import { eventMarks } from '@/lib/day-arc';
import { formatMinutes } from '@/lib/time';
import { useCalendar } from '../calendar/use-calendar';
import { Fit } from '../ui/Fit';
import { AnalogClock } from './AnalogClock';
import { DayArc } from './DayArc';
import { DateLine, DigitalClock } from './DigitalClock';

// The room each style leaves for the clock, in the arc's 1000 x 360 frame.
// Any face that is larger, such as Flip with seconds, is scaled down to fit.
const ROOM: Record<ArcStyle, { width: number; top: number; bottom: number }> = {
  arc: { width: 560, top: 66, bottom: 312 },
  band: { width: 560, top: 66, bottom: 312 },
  hours: { width: 540, top: 66, bottom: 312 },
  wave: { width: 380, top: 66, bottom: 312 },
  loop: { width: 560, top: 66, bottom: 312 },
  line: { width: 700, top: 44, bottom: 290 },
};
// Without an arc the clock moves down, to sit midway between the top bar and the search bar.
const NO_ARC = { width: 800, top: 138, bottom: 380 };

interface Props {
  clock: ClockSettings;
  now: Date;
  /** Small previews leave the times out, as they would be too small to read. */
  preview?: boolean;
  /** False shows the arc alone, for a Home with the clock turned off. */
  face?: boolean;
  /** Wraps the face, as "Arrange on Home" does to outline it. */
  around?: (face: ReactNode) => ReactNode;
}

/** The clock with the day arc around it, as wide as its container. */
export function ClockStage({ clock, now, preview, face = true, around = (f) => f }: Props) {
  const { arcStyle, dayArc: hasArc } = clock;
  const room = hasArc ? ROOM[arcStyle] : NO_ARC;
  // On Loop every face sits a little higher, to clear the moon when it passes below.
  const side = `${(1000 - room.width) / 20}%`;
  return (
    <div className="relative aspect-[1000/360] w-full">
      {hasArc && <Arc clock={clock} now={now} preview={preview} />}
      <Fit
        align={hasArc ? 'bottom' : 'center'}
        designWidth={room.width}
        style={{
          position: 'absolute',
          left: side,
          right: side,
          top: `${room.top / 3.6}%`,
          bottom: `${(360 - room.bottom) / 3.6}%`,
        }}
      >
        {face &&
          around(
            clock.kind === 'digital' ? (
              <div className={hasArc && (clock.digital === 'classic' || arcStyle === 'loop') ? 'pb-3.5' : ''}>
                <DigitalClock face={clock.digital} now={now} settings={clock} />
              </div>
            ) : (
              <div className={`flex flex-col items-center gap-[15px] ${!hasArc ? '' : arcStyle === 'loop' ? 'pb-3.5' : 'pb-2'}`}>
                <AnalogClock face={clock.analog} now={now} settings={clock} className="size-[185px]" />
                {clock.date && <DateLine now={now} format={clock.dateFormat} size={clock.dateSize} />}
              </div>
            ),
          )}
      </Fit>
    </div>
  );
}

function Arc({ clock, now, preview }: Props) {
  const appearance = appearanceStore.use();
  const { place } = placeStore.use();
  const { day, night } = dayTimes(appearance, now, place);
  const current = dayArc(appearance, now, place);
  // With the night turned off, the arc waits empty for the next day.
  const arc = current.sunUp || clock.arcNight
    ? { ...current, start: current.from }
    : { sunUp: true, start: day, length: 1440 - current.length, progress: null };

  // In minutes from now: when the arc begins, or 0 if it already has, and when it ends.
  const begins = arc.progress === null ? wrapDay(arc.start - now.getHours() * 60 - now.getMinutes()) : 0;
  const done = (arc.progress ?? 0) * arc.length;
  const events = useArcEvents(now, begins, begins + arc.length - done, clock.hour24, preview).map(({ text, minutes }) => ({
    text,
    progress: (done + minutes - begins) / arc.length,
  }));

  // Only real sun times are called sunrise and sunset.
  const real = appearance.schedule === 'sun' && place;
  // Near the poles there may be no sunrise or sunset to show.
  const labels = clock.arcTimes && !preview && !(real && (night - day) % 1440 === 0)
    ? {
        sunrise: formatMinutes(day, clock.hour24) + (real ? ' sunrise' : ''),
        sunset: formatMinutes(night, clock.hour24) + (real ? ' sunset' : ''),
      }
    : undefined;

  return (
    <DayArc
      style={clock.arcStyle}
      progress={arc.progress}
      sunUp={arc.sunUp}
      start={arc.start}
      length={arc.length || 1440}
      labels={labels}
      events={eventMarks(clock.arcStyle, events, arc.sunUp)}
    />
  );
}

const wrapDay = (minutes: number) => (minutes + 1440) % 1440;
const LONGEST = 24;

/** The next three events between two moments, given and returned in minutes from now. */
function useArcEvents(now: Date, from: number, to: number, hour24: boolean, preview?: boolean) {
  const { onArc, home } = calendarOptions.use();
  const { events } = useCalendar();
  const { items: alarms = [] } = alarmList.use();
  if (preview || !onArc) return [];
  const at = now.getTime();
  const rings = alarms.filter((a) => a.onArc).flatMap((alarm) =>
    ringsBetween(alarm, at + from * 60_000, at + to * 60_000).map((start): Occurrence => ({
      id: `${alarm.id} ${start}`, calendar: ALARM_CALENDAR, title: alarm.name || 'Alarm', start, end: start, allDay: false,
    })),
  );
  // The calendar's own copies of alarms would come twice.
  const shown = home === 'off' ? [] : events.filter((e) => e.calendar !== ALARM_CALENDAR);
  return upcoming([...shown, ...rings], at + from * 60_000, at + to * 60_000, 3).map(({ title, start }) => {
    const time = new Date(start);
    const name = title.length > LONGEST ? `${title.slice(0, LONGEST - 1).trimEnd()}…` : title;
    return { text: `${formatMinutes(time.getHours() * 60 + time.getMinutes(), hour24)}  ${name}`, minutes: (start - at) / 60_000 };
  });
}
