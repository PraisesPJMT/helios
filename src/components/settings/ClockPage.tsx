import { Link } from '@tanstack/react-router';
import { CircleCheck } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { appearanceStore, dayTimes, placeStore } from '@/lib/appearance';
import { calendarOptions } from '@/lib/calendar';
import {
  ANALOG_FACES, type AnalogFace, ARC_STYLES, type ArcStyle, type ClockSettings, clockStore, DIGITAL_FACES, type DigitalFace,
} from '@/lib/clock';
import { formatMinutes } from '@/lib/time';
import { AnalogClock } from '../clock/AnalogClock';
import { ClockStage } from '../clock/ClockStage';
import { DigitalClock, formatDate } from '../clock/DigitalClock';
import { useClockTime } from '../clock/useClockTime';
import { buttonClass, Card, Chip, SettingRow, Toggle } from '../ui/controls';
import { Fit } from '../ui/Fit';
import { SettingsPage } from './SettingsShell';

type Switch = 'seconds' | 'secondHand' | 'smooth' | 'date' | 'hour24' | 'dayArc' | 'arcTimes' | 'arcNight' | 'arcHideFocus';

const GRID = 'grid grid-cols-[repeat(auto-fit,minmax(270px,1fr))]';

export function ClockPage() {
  const clock = clockStore.use();
  const now = useClockTime(clock);
  const { set } = clockStore;
  // Digital and Analog choose the clock. Day arc only opens its settings.
  const [onArc, setOnArc] = useState(false);
  const tab = onArc ? 'arc' : clock.kind;

  const row = (key: Switch, title: string, detail: string) => (
    <SettingRow title={title} detail={detail} checked={clock[key]} onChange={(on) => set({ [key]: on })} />
  );
  const showKind = (kind: ClockSettings['kind']) => {
    setOnArc(false);
    set({ kind });
  };

  return (
    <SettingsPage title="Clock" action={<Link to="/" className={buttonClass('secondary')}>See on Home</Link>}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Chip selected={tab === 'digital'} onClick={() => showKind('digital')}>Digital</Chip>
          <Chip selected={tab === 'analog'} onClick={() => showKind('analog')}>Analog</Chip>
          <Chip selected={tab === 'arc'} onClick={() => setOnArc(true)}>Day arc</Chip>
        </div>
        {tab === 'arc' && (
          <label className="flex cursor-pointer items-center gap-3 text-sm/[1.4] font-medium">
            Show the day arc
            <Toggle checked={clock.dayArc} onChange={(on) => set({ dayArc: on })} />
          </label>
        )}
      </div>

      {tab === 'arc' ? (
        <DayArcTab clock={clock} now={now} row={row} />
      ) : (
        <>
          <div className={`${GRID} gap-4`}>
            {tab === 'digital'
              ? (Object.keys(DIGITAL_FACES) as DigitalFace[]).map((face) => (
                  <FaceCard
                    key={face}
                    {...DIGITAL_FACES[face]}
                    selected={clock.digital === face}
                    onSelect={() => set({ digital: face })}
                  >
                    <Fit className="h-[122px] w-[230px]">
                      <DigitalClock face={face} now={now} settings={clock} />
                    </Fit>
                  </FaceCard>
                ))
              : (Object.keys(ANALOG_FACES) as AnalogFace[]).map((face) => (
                  <FaceCard
                    key={face}
                    {...ANALOG_FACES[face]}
                    selected={clock.analog === face}
                    onSelect={() => set({ analog: face })}
                  >
                    <AnalogClock face={face} now={now} settings={clock} className="size-[132px]" />
                  </FaceCard>
                ))}
          </div>

          <div className={`${GRID} gap-5`}>
            <Card title="Show">
              {tab === 'digital'
                ? row('seconds', 'Seconds', 'Mono, Flip and Dots')
                : row('secondHand', 'Second hand', 'Moves once a second')}
              {row('date', 'Date', formatDate(now))}
            </Card>
            <Card title="Format">
              {tab === 'digital'
                ? row('hour24', '24 hour time', '10:42 instead of 10:42 am')
                : row('smooth', 'Smooth hands', 'Glide instead of tick')}
              {row('dayArc', 'Day arc', `Style: ${ARC_STYLES[clock.arcStyle].name}. Change it in the Day arc tab.`)}
            </Card>
          </div>
        </>
      )}
    </SettingsPage>
  );
}

interface DayArcTabProps {
  clock: ClockSettings;
  now: Date;
  row: (key: Switch, title: string, detail: string) => ReactNode;
}

function DayArcTab({ clock, now, row }: DayArcTabProps) {
  const appearance = appearanceStore.use();
  const { place } = placeStore.use();
  const { day, night } = dayTimes(appearance, now, place);
  const { onArc } = calendarOptions.use();
  return (
    <>
      <fieldset disabled={!clock.dayArc} className={`${GRID} min-w-0 gap-4 disabled:opacity-45`}>
        <legend className="sr-only">Day arc style</legend>
        {(Object.keys(ARC_STYLES) as ArcStyle[]).map((style) => (
          <FaceCard
            key={style}
            {...ARC_STYLES[style]}
            selected={clock.dayArc && clock.arcStyle === style}
            onSelect={() => clockStore.set({ arcStyle: style })}
          >
            {/* The person's own clock, so they see how the two go together. */}
            <div className="w-[290px] max-w-full">
              <ClockStage clock={{ ...clock, dayArc: true, arcStyle: style }} now={now} preview />
            </div>
          </FaceCard>
        ))}
      </fieldset>

      {clock.dayArc ? (
        <div className={`${GRID} gap-5`}>
          <Card title="Show on it">
            <SettingRow
              title="Events and alarms"
              detail="Up to three at a time"
              checked={onArc}
              onChange={(on) => calendarOptions.set({ onArc: on })}
            />
            {row(
              'arcTimes',
              'Sunrise and sunset times',
              `${formatMinutes(day, clock.hour24)} and ${formatMinutes(night, clock.hour24)} today`,
            )}
          </Card>
          <Card title="After sunset">
            {row('arcNight', 'Follow the night too', 'The moon travels from sunset to sunrise')}
            {row('arcHideFocus', 'Hide during focus', 'Until the session ends')}
          </Card>
        </div>
      ) : (
        <p role="status" className="text-secondary text-[15px]/[1.45]">The day arc is off. Your clock stays, events are still in Calendar and alarms still ring.</p>
      )}
    </>
  );
}

interface FaceCardProps {
  name: string;
  detail: string;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}

function FaceCard({ name, detail, selected, onSelect, children }: FaceCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`rounded-card relative flex h-[208px] cursor-pointer flex-col items-center justify-between overflow-hidden px-4 disabled:cursor-default pt-3 pb-3.5 ${
        selected
          ? 'bg-accent-soft inset-ring-accent inset-ring-2'
          : 'bg-surface inset-ring-subtle hover:inset-ring-strong inset-ring'
      }`}
    >
      <span className="grid h-[134px] w-full place-items-center">{children}</span>
      <span className="flex w-full items-center gap-2 text-sm/[1.4] font-medium">
        {selected && <CircleCheck size={16} className="text-accent" />}
        <span className={selected ? 'text-accent' : ''}>{name}</span>
        <span className="text-tertiary text-[13px]">{detail}</span>
      </span>
    </button>
  );
}
