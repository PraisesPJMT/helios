import { Link } from '@tanstack/react-router';
import { Calendar, Lightbulb, ListChecks, NotebookPen, Settings, Terminal, Timer } from 'lucide-react';
import { type FocusEvent, useEffect, useRef, useState } from 'react';
import { addDays, calendarOptions, eventsOn, eventSoon, monthName, startOfDay } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { useToolsOn } from '@/lib/tools';
import { useNow } from '@/lib/use-now';
import { EventRow } from '../calendar/EventRow';
import { MiniMonth } from '../calendar/MiniMonth';
import { useCalendar } from '../calendar/use-calendar';

const TILE = 'rounded-tile text-secondary hover:text-primary hover:bg-surface grid size-11 place-items-center border border-transparent hover:-translate-y-0.5 motion-reduce:hover:translate-y-0';
/** Long enough to cross the gap between the dock and the panel. */
const CLOSE_AFTER = 200;

/** The tools at the bottom right of Home. More join as they are built. */
export function Dock() {
  const { home } = calendarOptions.use();
  const on = useToolsOn();
  // With every tool off, the gear stands alone.
  if (home === 'off' && !Object.values(on).some(Boolean))
    return (
      <Link to="/settings/appearance" aria-label="Settings" title="Settings" className={TILE}>
        <Settings size={20} />
      </Link>
    );
  return (
    <div className="relative shrink-0">
      <nav aria-label="Tools" className="bg-surface border-subtle rounded-card flex items-center gap-0.5 border p-[5px]">
        {home !== 'off' && <CalendarTile pinned={home === 'always'} />}
        {on.notes && (
          <Link to="/notes" aria-label="Notes" title="Notes" className={TILE}>
            <NotebookPen size={20} />
          </Link>
        )}
        {on.ideas && (
          <Link to="/ideas" aria-label="Ideas" title="Ideas" className={TILE}>
            <Lightbulb size={20} />
          </Link>
        )}
        {on.tasks && (
          <Link to="/tasks" aria-label="Tasks" title="Tasks" className={TILE}>
            <ListChecks size={20} />
          </Link>
        )}
        {on.timer && (
          <Link to="/timer" aria-label="Timer and alarms" title="Timer and alarms" className={TILE}>
            <Timer size={20} />
          </Link>
        )}
        {on.desk && (
          <Link to="/desk" aria-label="Developer desk" title="Developer desk" className={TILE}>
            <Terminal size={20} />
          </Link>
        )}
        <hr className="bg-subtle h-6 w-px border-0" />
        <Link to="/settings/appearance" aria-label="Settings" title="Settings" className={TILE}>
          <Settings size={20} />
        </Link>
      </nav>
    </div>
  );
}

function CalendarTile({ pinned }: { pinned: boolean }) {
  const [open, setOpen] = useState(false);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(closing.current), []);

  const show = () => {
    clearTimeout(closing.current);
    setOpen(true);
  };
  const hide = () => {
    clearTimeout(closing.current);
    closing.current = setTimeout(() => setOpen(false), CLOSE_AFTER);
  };
  return (
    <div
      onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={(e: FocusEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget)) hide();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <Link to="/calendar" aria-label="Calendar" className={`${TILE} ${open ? '!bg-inset !border-subtle !text-primary' : ''}`}>
        <Calendar size={20} />
      </Link>
      {(open || pinned) && (
        // A narrow window has no room beside the clock, so there it opens on hover even when pinned.
        <div className={`animate-rise absolute right-0 bottom-full z-10 pb-4 ${open ? '' : 'max-[1279px]:hidden'}`}>
          <CalendarPanel pinned={pinned} />
        </div>
      )}
    </div>
  );
}

function CalendarPanel({ pinned }: { pinned: boolean }) {
  const now = useNow();
  const options = calendarOptions.use();
  const { hour24 } = clockStore.use();
  const { events } = useCalendar();
  const tomorrow = addDays(startOfDay(now), 1);
  const left = eventsOn(events, now).filter((e) => e.end > now.getTime());
  const next = (left.length > 0 ? left : eventsOn(events, tomorrow)).slice(0, 2);

  return (
    <section aria-label="Calendar" className="bg-raised border-strong rounded-card flex w-[340px] flex-col gap-1.5 border p-5 shadow-xl">
      <div className="flex items-center gap-2">
        <Calendar size={18} className="text-secondary" />
        <h2 className="flex-1 text-base/[1.35] font-semibold">{monthName(now)}</h2>
        <button
          type="button"
          onClick={() => calendarOptions.set({ home: pinned ? 'hover' : 'always' })}
          className="text-secondary hover:text-primary cursor-pointer text-[13px]/[1.4] font-medium"
        >
          {pinned ? 'Unpin' : 'Pin open'}
        </button>
      </div>
      <MiniMonth style={options.style} month={now} today={now} events={events} options={options} rowHeight={36} />
      <hr className="border-subtle" />
      {next.length === 0 && <p className="text-tertiary py-2 text-sm/[1.4] font-medium">Nothing planned today or tomorrow</p>}
      <ul>
        {next.map((event) => (
          <EventRow
            key={event.id}
            event={event}
            now={now.getTime()}
            title={event.title}
            time={left.length > 0 ? eventSoon(event, now.getTime(), hour24) : `Tomorrow, ${eventSoon(event, 0, hour24).toLowerCase()}`}
          />
        ))}
      </ul>
    </section>
  );
}
