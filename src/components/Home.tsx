import { Link } from '@tanstack/react-router';
import { Settings } from 'lucide-react';
import { clockStore } from '@/lib/clock';
import { formatMinutes } from '@/lib/time';
import { ClockStage } from './clock/ClockStage';
import { formatDate } from './clock/DigitalClock';
import { useClockTime } from './clock/useClockTime';
import { AiLinks } from './home/AiLinks';
import { Bookmarks } from './home/Bookmarks';
import { HomeQuote } from './home/HomeQuote';
import { SearchBar } from './home/SearchBar';

export function Home() {
  const clock = clockStore.use();
  const now = useClockTime(clock);

  return (
    // The clock and the search bar below it (496 tall together) are centred 40% of the way down.
    <main className="relative flex min-h-dvh flex-col overflow-x-clip px-8 pt-[max(92px,calc(40dvh-248px))] pb-6">
      <h1 className="sr-only">
        <time dateTime={now.toISOString()}>
          {formatMinutes(now.getHours() * 60 + now.getMinutes(), clock.hour24)}, {formatDate(now)}
        </time>
      </h1>
      <AiLinks />
      <HomeQuote />
      <div className="mx-auto mb-8 w-full max-w-[1000px]">
        <ClockStage clock={clock} now={now} />
      </div>
      <SearchBar />
      <div className="mt-auto flex items-end justify-between gap-6 pt-6">
        <div className="min-w-0 pb-2">
          <Bookmarks />
        </div>
        <nav aria-label="Tools" className="bg-surface border-subtle rounded-card shrink-0 border p-[5px]">
          <Link
            to="/settings/appearance"
            aria-label="Settings"
            title="Settings"
            className="rounded-tile text-secondary hover:text-primary grid size-11 place-items-center"
          >
            <Settings size={20} />
          </Link>
        </nav>
      </div>
    </main>
  );
}
