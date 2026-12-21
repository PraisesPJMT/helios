import { ArrowDown, ArrowUp } from 'lucide-react';
import { type KeyboardEvent, useId } from 'react';
import { askOnce } from '@/lib/reminders';
import { SOUNDS } from '@/lib/sounds';
import { pad } from '@/lib/time';
import { beat, countText, elapsed, isRunning, leftText, pause, start, timerOptions, type TimerState, timerStore } from '@/lib/timer';
import { useNow } from '@/lib/use-now';
import { Button, Chip } from '../ui/controls';
import { Dial } from './Dial';

const MINUTE = 60_000;
const PRESETS = [5, 10, 15, 30, 60];
const UNITS = [
  { name: 'hours', size: 60 * MINUTE, limit: 100 },
  { name: 'minutes', size: MINUTE, limit: 60 },
  { name: 'seconds', size: 1000, limit: 60 },
];

export function Countdown() {
  const { countdown } = timerStore.use();
  const now = useNow('second', beat(countdown.run));
  const { sound } = timerOptions.use();
  const { length, run, name } = countdown;
  const set = (patch: Partial<TimerState['countdown']>) => timerStore.set({ countdown: { ...timerStore.get().countdown, ...patch } });

  const passed = elapsed(run, now.getTime());
  const running = isRunning(run);
  const begun = running || passed > 0;
  const left = Math.max(0, length - passed);

  return (
    <>
      {begun ? (
        <Dial time={leftText(left)} detail={`left of ${countText(length)}`} part={left / length} />
      ) : (
        <div className="flex max-w-full flex-col items-center gap-[26px] py-10">
          <div role="group" aria-label="How long" className="flex max-w-full gap-3.5">
            {UNITS.map((unit) => <Unit key={unit.name} {...unit} length={length} onChange={(next) => set({ length: next })} />)}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {PRESETS.map((minutes) => (
              <Chip key={minutes} selected={length === minutes * MINUTE} onClick={() => set({ length: minutes * MINUTE })}>
                {minutes === 60 ? '1 hour' : `${minutes} min`}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <input
        aria-label="Name"
        placeholder="Name it"
        autoComplete="off"
        value={name}
        onChange={(e) => set({ name: e.target.value })}
        className="font-display placeholder:text-tertiary w-full max-w-[400px] rounded-[6px] bg-transparent py-1 text-center text-xl/[1.3] font-medium"
      />
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => set(begun ? { run: { done: 0 } } : { length: 5 * MINUTE, name: '' })}>Reset</Button>
        {running ? (
          <Button look="primary" onClick={() => set({ run: pause(run, Date.now()) })}>Pause</Button>
        ) : (
          <Button
            look="primary"
            disabled={length === 0}
            onClick={() => {
              void askOnce();
              set({ run: start(run, Date.now()) });
            }}
          >
            {begun ? 'Resume' : 'Start'}
          </Button>
        )}
        {begun && <Button onClick={() => set({ length: length + 5 * MINUTE })}>Add 5 minutes</Button>}
      </div>
      <p className="text-tertiary text-center text-sm/[1.4] font-medium">
        {sound === 'silent' ? 'Shows a message without a sound, even in another tab.' : `Rings with the ${SOUNDS[sound]} sound, even in another tab.`}
      </p>
    </>
  );
}

interface UnitProps {
  name: string;
  /** Milliseconds in one, and how many there can be. */
  size: number;
  limit: number;
  length: number;
  onChange: (length: number) => void;
}

function Unit({ name, size, limit, length, onChange }: UnitProps) {
  const id = useId();
  const value = Math.floor(length / size) % limit;
  const put = (next: number) => onChange(length + (((next % limit) + limit) % limit - value) * size);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    put(value + (e.key === 'ArrowUp' ? 1 : -1));
  };
  const arrow = (Icon: typeof ArrowUp, label: string, by: number) => (
    // The arrow keys do the same in the box, so Tab does not stop here.
    <button type="button" tabIndex={-1} aria-label={label} onClick={() => put(value + by)} className="text-secondary hover:text-primary grid w-full cursor-pointer place-items-center py-1">
      <Icon size={18} />
    </button>
  );
  return (
    <div className="bg-inset rounded-card focus-within:inset-ring-accent flex w-[150px] min-w-0 flex-col items-center py-3.5 focus-within:inset-ring-2">
      {arrow(ArrowUp, `More ${name}`, 1)}
      <input
        id={id}
        role="spinbutton"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={limit - 1}
        inputMode="numeric"
        autoComplete="off"
        value={pad(value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={onKeyDown}
        // The last two digits typed count, so it can be typed over without clearing it.
        onChange={(e) => put(Math.min(limit - 1, Number(e.target.value.replace(/\D/g, '').slice(-2))))}
        className="font-display w-full bg-transparent text-center text-[72px] leading-none font-light tabular-nums outline-none"
      />
      <label htmlFor={id} className="text-secondary mt-1 text-[13px]/[1.4] font-medium">{name}</label>
      {arrow(ArrowDown, `Fewer ${name}`, -1)}
    </div>
  );
}
