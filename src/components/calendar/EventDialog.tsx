import { useId, useState } from 'react';
import {
  type Calendar, calendarList, type CalendarEvent, dayKey, dayName, eventList, FIRST_CALENDAR, fromKey, WEEKDAYS,
} from '@/lib/calendar';
import { readEventText } from '@/lib/event-text';
import { add, insertAt, remove, replace } from '@/lib/list';
import { toUrl } from '@/lib/links';
import { newId } from '@/lib/lists';
import { allowReminders, REMIND } from '@/lib/reminders';
import { minutes, pad } from '@/lib/time';
import { showToast } from '@/lib/toast';
import { Chip } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Field, inputClass } from '../ui/Field';

interface Props {
  /** Leave out to add a new one. */
  event?: CalendarEvent;
  /** The day a new event starts on. */
  day: Date;
  calendars: Calendar[];
  onAdded?: (event: CalendarEvent) => void;
  onClose: () => void;
}

const toField = (total: number | undefined) => (total === undefined ? '' : `${pad(Math.floor(total / 60))}:${pad(total % 60)}`);

export function removeEvent(event: CalendarEvent) {
  const index = eventList.get().findIndex((e) => e.id === event.id);
  eventList.update((all) => remove(all, event.id));
  showToast(`${event.title} removed`, () => eventList.update((all) => insertAt(all, event, index)));
}

export function EventDialog({ event, day, calendars, onAdded, onClose }: Props) {
  const [text, setText] = useState(event?.title ?? '');
  // Undefined until someone changes the field, so it keeps following what is typed in "What".
  const [date, setDate] = useState(event?.date);
  const [start, setStart] = useState(event && toField(event.start));
  const [end, setEnd] = useState(event && toField(event.end));
  const [remind, setRemind] = useState(event ? event.remind : 10);
  const [link, setLink] = useState(event?.link ?? '');
  const own = calendars.filter((c) => c.kind === 'helios');
  const [calendar, setCalendar] = useState(event?.calendar ?? own.find((c) => c.shown)?.id ?? own[0]?.id);
  const [errors, setErrors] = useState<{ title?: string; date?: string; time?: string; remind?: string; link?: string }>({});
  const timeId = useId();

  const read = event ? { title: text.trim() } : readEventText(text, new Date());
  const dateValue = date ?? read.date ?? dayKey(day);
  const startValue = start ?? toField(read.start);
  const endValue = end ?? (start === undefined ? toField(read.end) : '');
  const understood = !event && (read.date || read.start !== undefined) && dateValue;

  const save = async () => {
    const address = link.trim() ? toUrl(link) : undefined;
    const problems = {
      title: read.title ? undefined : 'Say what it is first.',
      date: dateValue ? undefined : 'Pick a day.',
      time: endValue && !startValue ? 'Add when it starts, or clear both for all day.' : undefined,
      link: address === null ? `That is not a web address. The event has not been saved. Paste the meeting’s whole link, or leave it empty.` : undefined,
    };
    setErrors(problems);
    if (problems.title || problems.date || problems.time || problems.link) return false;
    if (remind !== null && !(await allowReminders().catch(() => false))) {
      setErrors({
        remind: `The browser does not allow reminders, so nothing is saved yet. Pick Never, or press ${event ? 'Save changes' : 'Add event'} to be asked again.`,
      });
      return false;
    }

    // Every Helios calendar may have been removed.
    if (!calendar) calendarList.update((all) => add(all, FIRST_CALENDAR));
    const from = startValue ? minutes(startValue) : undefined;
    const saved: CalendarEvent = {
      id: event?.id ?? newId(),
      calendar: calendar ?? FIRST_CALENDAR.id,
      title: read.title,
      date: dateValue,
      ...(from !== undefined && { start: from, end: endValue ? minutes(endValue) : (from + 60) % 1440 }),
      remind,
      ...(address && { link: address }),
      saved: Date.now(),
    };
    if (event) {
      eventList.update((all) => replace(all, saved));
      return;
    }
    eventList.update((all) => add(all, saved));
    onAdded?.(saved);
    const on = fromKey(dateValue);
    const today = dayKey(on) === dayKey(new Date());
    const near = Math.abs(on.getTime() - Date.now()) < 6 * 86_400_000;
    showToast(`${saved.title} added for ${today ? 'today' : near ? WEEKDAYS[on.getDay()] : dayName(on)}`, () =>
      eventList.update((all) => remove(all, saved.id)),
    );
  };

  const note = errors.time ?? 'Leave empty for all day';
  return (
    <Dialog
      title={event ? 'Edit event' : 'New event'}
      action={event ? 'Save changes' : 'Add event'}
      width={520}
      remove={event && { label: 'Remove event', onRemove: () => removeEvent(event) }}
      onSave={save}
      onClose={onClose}
    >
      <Field
        label="What"
        help={
          event
            ? undefined
            : understood
              ? `“${read.title}” on ${dayName(fromKey(dateValue))}${startValue ? ` at ${startValue}` : ''}`
              : 'You can type “tomorrow 3pm” here too'
        }
        error={errors.title}
        value={text}
        spellCheck
        autoFocus
        onChange={setText}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" type="date" error={errors.date} value={dateValue} onChange={setDate} />
        <fieldset className="flex min-w-0 flex-col gap-1.5">
          <legend className="mb-1.5 text-sm/[1.4] font-medium">Time</legend>
          <div className="flex items-center gap-1.5">
            <input
              type="time"
              aria-label="Starts"
              aria-describedby={timeId}
              value={startValue}
              onChange={(e) => setStart(e.target.value)}
              className={`${inputClass(!!errors.time)} min-w-0 flex-1 !px-2.5`}
            />
            <span className="text-secondary text-sm">to</span>
            <input
              type="time"
              aria-label="Ends"
              aria-describedby={timeId}
              value={endValue}
              onChange={(e) => {
                // The start must stop following the text too, or the two could drift apart.
                setStart(startValue);
                setEnd(e.target.value);
              }}
              className={`${inputClass(!!errors.time)} min-w-0 flex-1 !px-2.5`}
            />
          </div>
          <p id={timeId} role={errors.time ? 'alert' : undefined} className={`text-[13px]/[1.4] font-medium ${errors.time ? 'text-danger' : 'text-tertiary'}`}>
            {note}
          </p>
        </fieldset>
      </div>
      <Field
        label="Meeting link"
        type="url"
        placeholder="https://meet.google.com/…"
        error={errors.link}
        value={link}
        onChange={(value) => {
          setLink(value);
          setErrors((e) => ({ ...e, link: undefined }));
        }}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base/[1.35] font-semibold">Remind me</legend>
        <div className="flex flex-wrap gap-2">
          {REMIND.map(({ label, minutes: before }) => (
            <Chip
              key={label}
              selected={remind === before}
              onClick={() => {
                setRemind(before);
                setErrors({});
              }}
            >
              {label}
            </Chip>
          ))}
        </div>
        {errors.remind && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{errors.remind}</p>}
      </fieldset>
      {own.length > 1 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base/[1.35] font-semibold">Calendar</legend>
          <div className="flex flex-wrap gap-2">
            {own.map(({ id, name }) => (
              <Chip key={id} selected={calendar === id} onClick={() => setCalendar(id)}>{name}</Chip>
            ))}
          </div>
        </fieldset>
      )}
    </Dialog>
  );
}
