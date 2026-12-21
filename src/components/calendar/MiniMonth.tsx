import {
  type CalendarOptions, type CalendarStyle, dayKey, eventsOn, monthName, monthWeeks, type Occurrence, weekdays, weekNumber,
} from '@/lib/calendar';

interface Props {
  style: CalendarStyle;
  /** Any day in the month to show. */
  month: Date;
  today: Date;
  events: Occurrence[];
  options: Pick<CalendarOptions, 'monday' | 'weekNumbers'>;
  rowHeight: number;
}

const heat = (count: number) =>
  count === 0 ? 'bg-inset' : count === 1 ? 'bg-accent/18' : count === 2 ? 'bg-accent/42' : 'bg-accent/85 text-accent-contrast';

/** A small month in one of four styles, for Home and the settings previews. */
export function MiniMonth({ style, month, today, events, options, rowHeight }: Props) {
  const { monday, weekNumbers } = options;
  const grid = style === 'grid';
  const busy = eventsInMonth(month, monday, events);
  const label = `${monthName(month)}. Days with events: ${busy.filter((d) => d.count > 0 && d.inMonth).map((d) => d.day.getDate()).join(', ') || 'none'}`;
  const weeks = monthWeeks(month, monday);

  return (
    <div
      role="img"
      aria-label={label}
      className={`grid w-full text-center text-[13px]/[18px] font-medium ${grid ? '' : 'gap-0.5'}`}
      style={{ gridTemplateColumns: `${weekNumbers ? '24px ' : ''}repeat(7, minmax(0, 1fr))` }}
    >
      {weekNumbers && <span />}
      {weekdays(monday).map((name) => (
        <span key={name} className="text-tertiary grid h-[26px] place-items-center">{name.slice(0, 2)}</span>
      ))}
      {weeks.map((week, w) => [
        weekNumbers && (
          <span key={`w${w}`} className="text-tertiary grid place-items-center font-mono text-[11px]">{weekNumber(week)}</span>
        ),
        ...week.map((day, d) => {
          const { count, inMonth } = busy[w * 7 + d]!;
          const isToday = dayKey(day) === dayKey(today);
          const look = !inMonth
            ? `text-tertiary ${grid ? '' : 'opacity-55'}`
            : style === 'heat'
              ? `${heat(count)} ${isToday ? 'outline-primary outline-2 -outline-offset-2' : ''}`
              : !isToday
                ? ''
                : style === 'classic'
                  ? 'bg-accent text-accent-contrast'
                  : style === 'grid'
                    ? 'bg-accent-soft text-accent'
                    : 'text-accent';
          const dots = style === 'classic' || style === 'minimal';
          return (
            <span
              key={dayKey(day)}
              style={{ height: rowHeight }}
              className={`relative grid place-items-center ${grid ? 'border-subtle -mt-px -ml-px border' : 'rounded-chip'} ${look}`}
            >
              {day.getDate()}
              {isToday && style === 'minimal' ? (
                <i className="bg-accent absolute bottom-[3px] h-0.5 w-3.5 rounded-full" />
              ) : (
                dots && inMonth && count > 0 && !isToday && <i className="bg-accent absolute bottom-0.5 size-1 rounded-full" />
              )}
            </span>
          );
        }),
      ])}
    </div>
  );
}

function eventsInMonth(month: Date, monday: boolean, events: Occurrence[]) {
  return monthWeeks(month, monday).flat().map((day) => ({
    day,
    inMonth: day.getMonth() === month.getMonth(),
    count: eventsOn(events, day).length,
  }));
}
