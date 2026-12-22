import { calendarOptions } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { hiddenStore } from '@/lib/commands';
import { formatMinutes } from '@/lib/time';
import { isFocusing, timerOptions, timerStore } from '@/lib/timer';
import { ClockStage } from './clock/ClockStage';
import { formatDate } from './clock/DigitalClock';
import { useClockTime } from './clock/useClockTime';
import { FolderAccess } from './FolderAccess';
import { AiLinks } from './home/AiLinks';
import { Bookmarks } from './home/Bookmarks';
import { Dock } from './home/Dock';
import { Glance } from './home/Glance';
import { HomeQuote } from './home/HomeQuote';
import { SearchBar } from './home/SearchBar';
import { useWallpaper, WallpaperBackdrop } from './home/Wallpaper';
import { SyncStatus } from './sync/SyncStatus';

export function Home() {
  const clock = clockStore.use();
  const now = useClockTime(clock);
  const focusing = isFocusing(timerStore.use());
  const hidden = hiddenStore.use().hidden;
  const { hideHome } = timerOptions.use();
  const alone = hidden || (hideHome && focusing);
  // Every hook runs on every render, whatever is shown.
  const { home: calendarOnHome } = calendarOptions.use();
  const pinned = !alone && calendarOnHome === 'always';
  const wallpaper = useWallpaper();

  return (
    // The clock and the search bar below it (496 tall together) are centred 40% of the way down.
    <main data-glass={wallpaper ? '' : undefined} className="relative flex min-h-dvh flex-col overflow-x-clip px-8 pt-[max(92px,calc(40dvh-248px))] pb-6">
      <h1 className="sr-only">
        <time dateTime={now.toISOString()}>
          {formatMinutes(now.getHours() * 60 + now.getMinutes(), clock.hour24)}, {formatDate(now)}
        </time>
      </h1>
      {wallpaper && <WallpaperBackdrop url={wallpaper} />}
      {!alone && <AiLinks />}
      {!alone && <HomeQuote />}
      {/* A calendar that is always on takes the right side, so the clock moves over. */}
      <div className={pinned ? 'min-[1280px]:mr-[356px]' : ''}>
        <div className="mx-auto mb-8 w-full max-w-[1000px]">
          <ClockStage clock={clock.arcHideFocus && focusing ? { ...clock, dayArc: false } : clock} now={now} />
        </div>
        {!alone && <SearchBar />}
        <Glance alone={alone} />
      </div>
      {!alone && (
        <div className="mt-auto flex items-end justify-between gap-6 pt-6">
          <div className="min-w-0 pb-2">
            <Bookmarks />
          </div>
          <div className="flex shrink-0 items-center gap-5">
            <SyncStatus />
            <Dock />
          </div>
        </div>
      )}
      <FolderAccess />
    </main>
  );
}
