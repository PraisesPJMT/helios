import { Link } from '@tanstack/react-router';
import { Settings } from 'lucide-react';
import { clockStore } from '@/lib/clock';
import { formatMinutes } from '@/lib/time';
import { ClockStage } from './clock/ClockStage';
import { formatDate } from './clock/DigitalClock';
import { useClockTime } from './clock/useClockTime';

export function Home() {
  const clock = clockStore.use();
  const now = useClockTime(clock);

  return (
    // The clock and the search bar below it (496 tall together) are centred 40% of the way down.
    <main className="min-h-dvh overflow-x-clip px-lg pt-[max(24px,calc(40dvh-248px))]">
      <h1 className="sr-only">
        <time dateTime={now.toISOString()}>
          {formatMinutes(now.getHours() * 60 + now.getMinutes(), clock.hour24)}, {formatDate(now)}
        </time>
      </h1>
      <div className="mx-auto max-w-[1000px]">
        <ClockStage clock={clock} now={now} />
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
