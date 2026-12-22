import { AlarmClock, Pencil } from 'lucide-react';
import { useState } from 'react';
import { type Alarm, alarmDetail, alarmList, alarmTitle, isOn, onceDate } from '@/lib/alarms';
import { WEEKDAYS } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { focusLog, hoursText, lastWeek, timerStore } from '@/lib/timer';
import { useNow } from '@/lib/use-now';
import { AppRail } from '../AppRail';
import { Button, Chip, Toggle } from '../ui/controls';
import { StorageProblem } from '../ui/ListManager';
import { AlarmDialog } from './AlarmDialog';
import { Countdown } from './Countdown';
import { Focus } from './Focus';
import { RingingCards } from './RingingCards';
import { Stopwatch } from './Stopwatch';

const TABS = { focus: 'Focus', countdown: 'Countdown', stopwatch: 'Stopwatch' };

export function TimerPage() {
  const { tab } = timerStore.use();
  const { failed } = alarmList.use();
  const [editing, setEditing] = useState<{ alarm?: Alarm } | null>(null);
  return (
    <div className="flex h-dvh">
      <AppRail />
      <main className="min-w-0 flex-1 overflow-y-auto px-10 py-8">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-6">
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-[44px]/[1.1] font-medium tracking-[-0.02em]">Timer and alarms</h1>
            <Button look="primary" onClick={() => setEditing({})}>New alarm</Button>
          </div>
          {failed && <StorageProblem onRetry={alarmList.retry} />}
          <div className="grid items-start gap-6 min-[1100px]:grid-cols-[minmax(0,1fr)_420px]">
            <section aria-label={TABS[tab]} className="bg-surface border-subtle rounded-card flex min-h-[700px] flex-col items-center justify-center gap-6 border p-6">
              <div role="group" aria-label="Kind of timer" className="flex flex-wrap justify-center gap-2">
                {(Object.keys(TABS) as (keyof typeof TABS)[]).map((key) => (
                  <Chip key={key} selected={tab === key} onClick={() => timerStore.set({ tab: key })}>{TABS[key]}</Chip>
                ))}
              </div>
              {tab === 'focus' ? <Focus /> : tab === 'countdown' ? <Countdown /> : <Stopwatch />}
            </section>
            <div className="flex min-w-0 flex-col gap-5">
              <Alarms onEdit={(alarm) => setEditing({ alarm })} />
              <RingingCards />
              <LastWeek />
            </div>
          </div>
        </div>
      </main>
      {editing && <AlarmDialog {...editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function Alarms({ onEdit }: { onEdit: (alarm: Alarm) => void }) {
  const now = useNow();
  const { hour24 } = clockStore.use();
  const { items } = alarmList.use();
  const alarms = [...(items ?? [])].sort((a, b) => a.time - b.time);

  const turn = (alarm: Alarm, on: boolean) => {
    const at = new Date();
    alarmList.update((all) =>
      all.map((a) => (a.id === alarm.id ? { ...a, on, saved: at.getTime(), ...(a.days.length === 0 && { date: onceDate(a, at) }) } : a)),
    );
  };

  return (
    <section className="bg-surface border-subtle rounded-card p-card flex flex-col gap-1.5 border">
      <h2 className="flex items-center gap-2 text-base/[1.35] font-semibold">
        <AlarmClock size={18} className="text-secondary" />
        Alarms
      </h2>
      {items && alarms.length === 0 && <p className="text-tertiary py-row text-sm/[1.4]">No alarms yet. They ring while your browser is running.</p>}
      <ul className="flex flex-col gap-1.5">
        {alarms.map((alarm) => {
          const title = alarmTitle(alarm, hour24);
          return (
            <li key={alarm.id} className="py-row flex items-center gap-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5 font-medium">
                <span className="truncate text-sm/[1.4]" title={title}>{title}</span>
                <span className="text-tertiary text-[13px]/[1.4]">{alarmDetail(alarm, now, hour24)}</span>
              </span>
              <button
                type="button"
                aria-label={`Edit ${title}`}
                title="Edit"
                onClick={() => onEdit(alarm)}
                className="rounded-tile text-secondary hover:text-primary grid size-[34px] shrink-0 cursor-pointer place-items-center"
              >
                <Pencil size={18} />
              </button>
              <Toggle label={title} checked={isOn(alarm, now.getTime())} onChange={(on) => turn(alarm, on)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The height of the longest day's bar. */
const BAR = 78;

function LastWeek() {
  const now = useNow();
  const { items = [] } = focusLog.use();
  const days = lastWeek(items, now);
  const total = days.reduce((sum, d) => sum + d.minutes, 0);
  const most = Math.max(...days.map((d) => d.minutes), 1);
  return (
    <section className="bg-surface border-subtle rounded-card p-card flex flex-col gap-1.5 border">
      <div className="flex items-center justify-between gap-2.5">
        <h2 className="text-base/[1.35] font-semibold">Last 7 days</h2>
        <span className="text-tertiary text-[13px]/[1.4] font-medium">{total > 0 ? `${hoursText(total)} focused` : 'No sessions yet'}</span>
      </div>
      <ul className="flex h-[110px] items-end justify-between">
        {days.map(({ date, minutes }, i) => (
          <li key={i} title={`${WEEKDAYS[date.getDay()]}: ${hoursText(minutes)}`} className="flex w-8 flex-col items-center gap-1.5">
            <span
              style={{ height: Math.max(3, (minutes / most) * BAR) }}
              className={`w-full rounded-[min(6px,50%)] ${i === 6 ? 'bg-accent' : 'bg-strong'}`}
            />
            <span aria-hidden className="text-tertiary text-[13px]/[1.4] font-medium">{WEEKDAYS[date.getDay()]!.slice(0, 3)}</span>
            <span className="sr-only">{WEEKDAYS[date.getDay()]}, {hoursText(minutes)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
