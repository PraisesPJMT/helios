import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { clockStore } from '@/lib/clock';
import { allowReminders } from '@/lib/reminders';
import { formatMinutes, minutes } from '@/lib/time';
import { timerOptions } from '@/lib/timer';
import { SoundChips } from '../timer/SoundChips';
import { buttonClass, Card, Chip, SettingRow } from '../ui/controls';
import { Field } from '../ui/Field';
import { SettingsPage } from './SettingsShell';

const NOTIFICATIONS = { permissions: ['notifications' as const] };

/** Whether the browser lets Helios show messages, kept up to date. */
function useAllowed() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    // Not there in a page opened without the extension, as in tests.
    if (!browser?.permissions) return;
    const look = () => void browser.permissions.contains(NOTIFICATIONS).then(setAllowed);
    look();
    browser.permissions.onAdded.addListener(look);
    browser.permissions.onRemoved.addListener(look);
    return () => {
      browser.permissions.onAdded.removeListener(look);
      browser.permissions.onRemoved.removeListener(look);
    };
  }, []);
  return allowed;
}

export function TimerSettingsPage() {
  const options = timerOptions.use();
  const { set } = timerOptions;
  const { hour24 } = clockStore.use();
  const allowed = useAllowed();
  const [refused, setRefused] = useState(false);

  const allow = async () => {
    const yes = await allowReminders().catch(() => false);
    setRefused(!yes);
    return yes;
  };

  const forbid = async () => browser.permissions.remove(NOTIFICATIONS);

  const time = (value: string) => formatMinutes(minutes(value), hour24);
  return (
    <SettingsPage title="Timer and alarms" action={<Link to="/timer" className={buttonClass('secondary')}>Open the timer</Link>}>
      <div className="grid items-start gap-5 min-[1100px]:grid-cols-2">
        <Card title="Focus sessions">
          <Choice label="Focus for" values={[15, 25, 45, 60]} unit="min" value={options.focus} onChange={(focus) => set({ focus })} />
          <Choice label="Short break" values={[3, 5, 10]} unit="min" value={options.short} onChange={(short) => set({ short })} />
          <Choice label="Long break after" values={[2, 4, 0]} unit="sessions" value={options.longAfter} onChange={(longAfter) => set({ longAfter })} />
          <SettingRow title="Start breaks by themselves" detail="No click needed" checked={options.autoBreak} onChange={(autoBreak) => set({ autoBreak })} />
          <SettingRow title="Hide everything but the clock" detail="While you focus" checked={options.hideHome} onChange={(hideHome) => set({ hideHome })} />
        </Card>
        <Card title="Alarms">
          <div role="group" aria-label="Sound" className="flex flex-col gap-2.5 py-1">
            <span className="text-sm/[1.4] font-medium">Sound</span>
            <SoundChips value={options.sound} onChange={(sound) => set({ sound })} />
          </div>
          <Choice label="Snooze for" values={[5, 10, 15]} unit="min" value={options.snooze} onChange={(snooze) => set({ snooze })} />
          <SettingRow
            title="Browser notifications"
            detail={allowed ? 'Allowed' : 'Off. Alarms still ring and show in Helios.'}
            checked={allowed}
            onChange={(on) => void (on ? allow() : forbid())}
          />
          <SettingRow
            title="Remind me about tasks"
            detail="At their due time"
            checked={options.tasks && allowed}
            onChange={async (on) => set({ tasks: on && (await allow()) })}
          />
          {refused && !allowed && (
            <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">
              The browser does not allow notifications, so nothing was changed. Your alarms are safe and still ring. Turn the switch on to be asked again.
            </p>
          )}
          <SettingRow
            title="Quiet hours"
            detail={`${time(options.quietFrom)} to ${time(options.quietTo)}, shown without a sound`}
            checked={options.quiet}
            onChange={(quiet) => set({ quiet })}
          />
          {options.quiet && (
            <div className="grid grid-cols-2 gap-3 pb-2">
              <Field label="From" type="time" value={options.quietFrom} onChange={(v) => v && set({ quietFrom: v })} />
              <Field label="To" type="time" value={options.quietTo} onChange={(v) => v && set({ quietTo: v })} />
            </div>
          )}
          <p className="text-tertiary text-[13px]/[1.4] font-medium">Alarms ring while your browser is running. Closing this tab is fine.</p>
        </Card>
      </div>
    </SettingsPage>
  );
}

interface ChoiceProps {
  label: string;
  /** 0 means never. */
  values: number[];
  unit: string;
  value: number;
  onChange: (value: number) => void;
}

function Choice({ label, values, unit, value, onChange }: ChoiceProps) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2.5 py-1">
      <span className="text-sm/[1.4] font-medium">{label}</span>
      <div className="flex flex-wrap gap-2">
        {values.map((v) => (
          <Chip key={v} selected={v === value} onClick={() => onChange(v)}>{v === 0 ? 'Never' : `${v} ${unit}`}</Chip>
        ))}
      </div>
    </div>
  );
}
