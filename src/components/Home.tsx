import { Link } from '@tanstack/react-router';
import { Settings } from 'lucide-react';
import { appearanceStore, dayArc, placeStore } from '@/lib/appearance';
import { clockStore } from '@/lib/clock';
import { formatMinutes } from '@/lib/time';
import { AnalogClock } from './clock/AnalogClock';
import { DateLine, DigitalClock, formatDate } from './clock/DigitalClock';
import { useClockTime } from './clock/useClockTime';
import { DayArc } from './DayArc';
import { Fit } from './ui/Fit';

export function Home() {
  const clock = clockStore.use();
  const now = useClockTime(clock);
  const appearance = appearanceStore.use();
  const { place } = placeStore.use();
  const arc = dayArc(appearance, now, place);
  const { sunUp } = arc;

  // Only real sun times are called sunrise and sunset.
  const sun = appearance.schedule === 'sun' && place;
  const label = (time: number, rises: boolean) =>
    formatMinutes(time, clock.hour24) + (sun ? (rises ? ' sunrise' : ' sunset') : '');

  return (
    <main className="grid min-h-dvh place-items-center p-lg">
      <h1 className="sr-only">
        <time dateTime={now.toISOString()}>
          {formatMinutes(now.getHours() * 60 + now.getMinutes(), clock.hour24)}, {formatDate(now)}
        </time>
      </h1>
      <div className="relative aspect-[1000/370] w-full max-w-[1000px]">
        {clock.dayArc && (
          <DayArc progress={arc.progress} start={label(arc.from, sunUp)} end={label(arc.to, !sunUp)} />
        )}
        <Fit align="bottom" className="!absolute inset-x-[20%] top-[18%] bottom-[16%]">
          {clock.kind === 'digital' ? (
            <div className={clock.digital === 'classic' ? 'pb-3.5' : ''}>
              <DigitalClock face={clock.digital} now={now} settings={clock} />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-[15px] pb-2">
              <AnalogClock face={clock.analog} now={now} settings={clock} className="size-[185px]" />
              {clock.date && <DateLine now={now} />}
            </div>
          )}
        </Fit>
      </div>
      <nav aria-label="Tools" className="bg-surface border-subtle rounded-card fixed right-8 bottom-6 border p-[5px]">
        <Link
          to="/settings/appearance"
          aria-label="Settings"
          title="Settings"
          className="rounded-tile text-secondary hover:text-primary grid size-11 place-items-center"
        >
          <Settings size={20} />
        </Link>
      </nav>
    </main>
  );
}
