import { Calendar as CalendarIcon, CircleCheck, Globe } from 'lucide-react';
import { CALENDAR_STYLES, type CalendarOptions, calendarList, calendarOptions, type CalendarStyle, feedList, ON_HOME, removeCalendar } from '@/lib/calendar';
import { isStale } from '@/lib/feeds';
import { shortUrl } from '@/lib/links';
import { useNow } from '@/lib/use-now';
import { MiniMonth } from '../calendar/MiniMonth';
import { useCalendar } from '../calendar/use-calendar';
import { CalendarDialog } from '../lists/CalendarDialog';
import { Chip, SettingRow } from '../ui/controls';
import { ListPage } from './ListPage';

export function CalendarSettingsPage() {
  const options = calendarOptions.use();
  const { set } = calendarOptions;
  const { events } = useCalendar();
  const { items: feeds = [] } = feedList.use();
  const now = useNow();

  return (
    <ListPage
      title="Calendar"
      add="Add calendar"
      list={calendarList}
      onRemove={removeCalendar}
      row={({ id, name, kind, url }) => ({
        name,
        title: name,
        detail:
          kind === 'helios'
            ? 'Helios calendar'
            : `${shortUrl(url!)}${isStale(feeds.find((f) => f.id === id)) ? ', did not answer' : ''}`,
        mark: kind === 'helios' ? <CalendarIcon size={22} className="shrink-0" /> : <Globe size={22} className="shrink-0" />,
      })}
      empty={{
        icon: CalendarIcon,
        title: 'No calendars yet',
        detail: 'Make one in Helios, or add the address of one you already use.',
        action: 'Add your first calendar',
      }}
      dialog={({ items: _, ...props }) => <CalendarDialog {...props} />}
      before={
        <>
          <div role="group" aria-label="Show on Home" className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm/[1.4] font-medium">Show on Home</span>
            {(Object.keys(ON_HOME) as CalendarOptions['home'][]).map((home) => (
              <Chip key={home} selected={options.home === home} onClick={() => set({ home })}>{ON_HOME[home]}</Chip>
            ))}
          </div>
          <div role="group" aria-label="Style" className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-3.5">
            {(Object.keys(CALENDAR_STYLES) as CalendarStyle[]).map((style) => {
              const selected = options.style === style;
              return (
                <button
                  key={style}
                  type="button"
                  aria-label={CALENDAR_STYLES[style]}
                  aria-pressed={selected}
                  onClick={() => set({ style })}
                  className={`rounded-card bg-surface flex cursor-pointer flex-col gap-2 px-3 py-3.5 ${
                    selected ? 'inset-ring-primary inset-ring-2' : 'inset-ring-subtle hover:inset-ring-strong inset-ring'
                  }`}
                >
                  <span className={`flex items-center gap-[7px] text-sm/[1.4] font-medium ${selected ? 'text-primary font-semibold' : ''}`}>
                    {selected && <CircleCheck size={16} />}
                    {CALENDAR_STYLES[style]}
                  </span>
                  <MiniMonth style={style} month={now} today={now} events={events} options={options} rowHeight={29} />
                </button>
              );
            })}
          </div>
        </>
      }
      options={
        <>
          <SettingRow title="Week starts on Monday" detail="Turn off for Sunday" checked={options.monday} onChange={(monday) => set({ monday })} />
          <SettingRow title="Week numbers" detail="Shown at the left edge" checked={options.weekNumbers} onChange={(weekNumbers) => set({ weekNumbers })} />
          <SettingRow title="Events on the day arc" detail="Up to three at a time" checked={options.onArc} onChange={(onArc) => set({ onArc })} />
        </>
      }
    />
  );
}
