import { AlarmClock } from 'lucide-react';
import { useState } from 'react';
import { type Alarm, alarmList, EARLY, earlyText, onceDate, removeAlarm } from '@/lib/alarms';
import { dayKey, WEEKDAYS } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { add, replace } from '@/lib/list';
import { newId } from '@/lib/lists';
import { askOnce } from '@/lib/reminders';
import { toUrl } from '@/lib/links';
import { formatMinutes, minutes, pad } from '@/lib/time';
import { timerOptions } from '@/lib/timer';
import { Chip, SettingRow } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SoundChips } from './SoundChips';

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const toField = (total: number) => `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;

/** Leave the alarm out to add a new one. */
export function AlarmDialog({ alarm, onClose }: { alarm?: Alarm; onClose: () => void }) {
  const { hour24 } = clockStore.use();
  const now = new Date();
  const [time, setTime] = useState(alarm ? toField(alarm.time) : toField(((now.getHours() + 1) % 24) * 60));
  const [name, setName] = useState(alarm?.name ?? '');
  const [often, setOften] = useState(!!alarm?.every);
  const [every, setEvery] = useState(String(alarm?.every?.minutes ?? 90));
  const [until, setUntil] = useState(toField(alarm?.every?.until ?? 18 * 60));
  const [days, setDays] = useState(alarm?.days ?? []);
  const [sound, setSound] = useState(alarm?.sound ?? timerOptions.get().sound);
  const [onArc, setOnArc] = useState(alarm?.onArc ?? true);
  const [early, setEarly] = useState(alarm?.early ?? 0);
  const [link, setLink] = useState(alarm?.link ?? '');
  const [linkError, setLinkError] = useState('');
  const [error, setError] = useState('');

  const at = time ? minutes(time) : undefined;
  const repeat = often ? { minutes: Number(every), until: minutes(until || '00:00') } : undefined;
  const right = !repeat || (Number.isInteger(repeat.minutes) && repeat.minutes >= 5 && repeat.minutes <= 720);
  const date = at === undefined || !right ? undefined : onceDate({ time: at, every: repeat }, now);

  const save = () => {
    if (!right) {
      setError('Use a whole number of minutes, from 5 to 720.');
      return false;
    }
    const address = link.trim() ? toUrl(link) : undefined;
    if (address === null) {
      setLinkError('That is not a web address. The alarm has not been saved. Paste the meeting’s whole link, or leave it empty.');
      return false;
    }
    // It still rings if the answer is no.
    void askOnce();
    const saved: Alarm = {
      id: alarm?.id ?? newId(),
      name: name.trim(),
      time: at!,
      every: repeat,
      days,
      date: days.length === 0 ? onceDate({ time: at!, every: repeat }, new Date()) : undefined,
      sound,
      onArc,
      on: true,
      saved: Date.now(),
      ...(!often && early > 0 && { early }),
      ...(address && { link: address }),
    };
    alarmList.update((all) => (alarm ? replace(all, saved) : add(all, saved)));
  };

  return (
    <Dialog
      title={alarm ? 'Edit alarm' : 'New alarm'}
      action="Save alarm"
      width={520}
      icon={<span className="bg-inset rounded-tile grid size-12 place-items-center"><AlarmClock size={24} /></span>}
      remove={alarm && { label: 'Remove alarm', onRemove: () => removeAlarm(alarm) }}
      onSave={save}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label={often ? 'From' : 'Time'} type="time" required autoFocus value={time} onChange={setTime} />
        <Field label="Name" spellCheck value={name} onChange={setName} />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base/[1.35] font-semibold">Rings</legend>
        <div className="flex flex-wrap gap-2">
          <Chip selected={!often} onClick={() => setOften(false)}>At that time</Chip>
          <Chip selected={often} onClick={() => setOften(true)}>Every so often</Chip>
        </div>
        {!often && (
          <div role="group" aria-label="Before something starts" className="flex flex-wrap gap-2 pt-1">
            {EARLY.map((m) => (
              <Chip key={m} selected={early === m} onClick={() => setEarly(m)}>
                {m === 0 ? 'On time' : earlyText(m)}
              </Chip>
            ))}
          </div>
        )}
        {often && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Field
              label="Minutes between"
              type="number"
              min={5}
              max={720}
              error={error}
              value={every}
              onChange={(value) => {
                setEvery(value);
                setError('');
              }}
            />
            <Field label="Until" type="time" required value={until} onChange={setUntil} />
          </div>
        )}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base/[1.35] font-semibold">Repeat</legend>
        <div className="flex flex-wrap gap-1.5">
          {WEEK.map((day) => (
            <Chip
              key={day}
              selected={days.includes(day)}
              aria-label={WEEKDAYS[day]}
              onClick={() => setDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day])}
            >
              {WEEKDAYS[day]!.slice(0, 3)}
            </Chip>
          ))}
        </div>
        {days.length === 0 && date && (
          <p className="text-tertiary text-[13px]/[1.4] font-medium">
            {date === dayKey(now) ? 'Today only' : 'Tomorrow only'}. Pick days to repeat it.
          </p>
        )}
      </fieldset>
      <Field
        label="Meeting link"
        type="url"
        placeholder="https://meet.google.com/…"
        error={linkError}
        value={link}
        onChange={(value) => {
          setLink(value);
          setLinkError('');
        }}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base/[1.35] font-semibold">Sound</legend>
        <SoundChips value={sound} onChange={setSound} />
      </fieldset>
      <SettingRow
        title="Show on the day arc"
        detail={often ? 'Adds a marker each time' : `Adds a marker at ${at === undefined ? 'its time' : formatMinutes(at, hour24)}`}
        checked={onArc}
        onChange={setOnArc}
      />
    </Dialog>
  );
}
