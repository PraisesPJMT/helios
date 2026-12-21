import { Link } from '@tanstack/react-router';
import { CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { ANALOG_FACES, type AnalogFace, clockStore, DIGITAL_FACES, type DigitalFace } from '@/lib/clock';
import { AnalogClock } from '../clock/AnalogClock';
import { DigitalClock, formatDate } from '../clock/DigitalClock';
import { useClockTime } from '../clock/useClockTime';
import { buttonClass, Card, Chip, SettingRow } from '../ui/controls';
import { Fit } from '../ui/Fit';
import { SettingsPage } from './SettingsShell';

export function ClockPage() {
  const clock = clockStore.use();
  const now = useClockTime(clock);
  const { set } = clockStore;

  const row = (key: 'seconds' | 'secondHand' | 'smooth' | 'date' | 'hour24' | 'dayArc', title: string, detail: string) => (
    <SettingRow title={title} detail={detail} checked={clock[key]} onChange={(on) => set({ [key]: on })} />
  );

  return (
    <SettingsPage title="Clock" action={<Link to="/" className={buttonClass('secondary')}>See on Home</Link>}>
      <div className="flex gap-2">
        <Chip selected={clock.kind === 'digital'} onClick={() => set({ kind: 'digital' })}>Digital</Chip>
        <Chip selected={clock.kind === 'analog'} onClick={() => set({ kind: 'analog' })}>Analog</Chip>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(270px,1fr))] gap-4">
        {clock.kind === 'digital'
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

      <div className="grid grid-cols-[repeat(auto-fit,minmax(270px,1fr))] gap-5">
        <Card title="Show">
          {clock.kind === 'digital'
            ? row('seconds', 'Seconds', 'Mono, Flip and Dots')
            : row('secondHand', 'Second hand', 'Moves once a second')}
          {row('date', 'Date', formatDate(now))}
        </Card>
        <Card title="Format">
          {clock.kind === 'digital'
            ? row('hour24', '24 hour time', '10:42 instead of 10:42 am')
            : row('smooth', 'Smooth hands', 'Glide instead of tick')}
          {row('dayArc', 'Day arc', 'Sun, sunrise and sunset around the clock')}
        </Card>
      </div>
    </SettingsPage>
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
      className={`rounded-card relative flex h-[208px] cursor-pointer flex-col items-center justify-between overflow-hidden px-4 pt-3 pb-3.5 ${
        selected
          ? 'bg-accent-soft inset-ring-accent inset-ring-2'
          : 'bg-surface inset-ring-subtle hover:inset-ring-strong inset-ring'
      }`}
    >
      <span className="grid h-[134px] place-items-center">{children}</span>
      <span className="flex w-full items-center gap-2 text-sm/[1.4] font-medium">
        {selected && <CircleCheck size={16} className="text-accent" />}
        <span className={selected ? 'text-accent' : ''}>{name}</span>
        <span className="text-tertiary text-[13px]">{detail}</span>
      </span>
    </button>
  );
}
