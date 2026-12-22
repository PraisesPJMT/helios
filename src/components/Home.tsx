import { useSearch } from '@tanstack/react-router';
import { calendarOptions } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { hiddenStore } from '@/lib/commands';
import { aiOptions, bookmarkOptions } from '@/lib/lists';
import { quoteOptions } from '@/lib/quotes';
import { formatMinutes } from '@/lib/time';
import { isFocusing, timerOptions, timerStore } from '@/lib/timer';
import { homeStore, type HomeWidget } from '@/lib/widgets';
import { ClockStage } from './clock/ClockStage';
import { formatDate } from './clock/DigitalClock';
import { useClockTime } from './clock/useClockTime';
import { FolderAccess } from './FolderAccess';
import { AiLinks } from './home/AiLinks';
import { ArrangeBar, Slot } from './home/Arrange';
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
  const home = homeStore.use();
  const on: Record<HomeWidget, boolean> = {
    ...home,
    dayArc: clock.dayArc,
    ai: aiOptions.use().onHome,
    quotes: quoteOptions.use().onHome,
    bookmarks: bookmarkOptions.use().onHome,
    wallpaper: !!wallpaper,
  };
  // Home is also the page for an unknown address, so the search is read loosely.
  const { arrange } = useSearch({ strict: false }) as { arrange?: boolean };
  const arranging = !!arrange && !alone;
  const stage = clock.arcHideFocus && focusing ? { ...clock, dayArc: false } : clock;
  const showClock = on.clock || alone;

  return (
    // The clock and the search bar below it (496 tall together) are centred 40% of the way down.
    <main data-glass={wallpaper ? '' : undefined} className="relative flex min-h-dvh flex-col overflow-x-clip px-8 pt-[max(92px,calc(40dvh-248px))] pb-6">
      <h1 className="sr-only">
        <time dateTime={now.toISOString()}>
          {formatMinutes(now.getHours() * 60 + now.getMinutes(), clock.hour24)}, {formatDate(now)}
        </time>
      </h1>
      {wallpaper && <WallpaperBackdrop url={wallpaper} />}
      {!alone && on.ai && (
        <Slot arranging={arranging} widget="ai" name="AI links" className="absolute top-7 left-8 max-w-[45%]">
          <AiLinks />
        </Slot>
      )}
      {!alone && on.quotes && (
        <Slot arranging={arranging} widget="quotes" name="the quote" className="absolute top-[30px] right-8 max-w-[min(460px,45%)]">
          <HomeQuote />
        </Slot>
      )}
      {/* A calendar that is always on takes the right side, so the clock moves over. */}
      <div className={pinned ? 'min-[1280px]:mr-[356px]' : ''}>
        {(showClock || stage.dayArc) && (
          <div className="mx-auto mb-8 w-full max-w-[1000px]">
            <ClockStage
              clock={stage}
              now={now}
              face={showClock}
              around={(face) => (
                <Slot arranging={arranging} widget="clock" name="the clock">
                  {face}
                </Slot>
              )}
            />
          </div>
        )}
        {!alone && on.search && (
          <Slot arranging={arranging} widget="search" name="search" className="mx-auto w-full max-w-[680px]">
            <SearchBar />
          </Slot>
        )}
        <div className="mt-6">
          <Slot arranging={arranging && on.glance} widget="glance" name="the glance line" className="mx-auto w-fit">
            <Glance alone={alone} on={on.glance} arranging={arranging} />
          </Slot>
        </div>
      </div>
      {!alone && (
        <div className="mt-auto flex items-end justify-between gap-6 pt-6">
          <div className="min-w-0 pb-2">
            {on.bookmarks && (
              <Slot arranging={arranging} widget="bookmarks" name="bookmarks">
                <Bookmarks />
              </Slot>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-5">
            <SyncStatus />
            <Dock />
          </div>
        </div>
      )}
      {arranging && <ArrangeBar hidden={(Object.keys(on) as HomeWidget[]).filter((w) => w !== 'wallpaper' && !on[w])} />}
      <FolderAccess />
    </main>
  );
}
