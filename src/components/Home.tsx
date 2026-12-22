import { useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { calendarOptions } from '@/lib/calendar';
import { CLOCK_SIZES, clockStore } from '@/lib/clock';
import { hiddenStore } from '@/lib/commands';
import { aiOptions, bookmarkOptions } from '@/lib/lists';
import { quoteOptions } from '@/lib/quotes';
import { formatMinutes } from '@/lib/time';
import { isFocusing, timerOptions, timerStore } from '@/lib/timer';
import { type Column, type Corner, type CornerWidget, homeStore, type HomeWidget, type Panel, PANELS, pinned as pinnedPanels, setWidget, unpinPanel } from '@/lib/widgets';
import { ClockStage } from './clock/ClockStage';
import { formatDate } from './clock/DigitalClock';
import { useClockTime } from './clock/useClockTime';
import { FolderAccess } from './FolderAccess';
import { AiLinks } from './home/AiLinks';
import { ArrangeBar, cornerArrow, CORNER_WIDGET_NAMES, CornerZone, PanelColumn, panelArrow, Slot } from './home/Arrange';
import { Bookmarks } from './home/Bookmarks';
import { Dock } from './home/Dock';
import { Glance } from './home/Glance';
import { HomeQuote } from './home/HomeQuote';
import { PinnedPanel, usePanelOn } from './home/Panels';
import { SearchBar } from './home/SearchBar';
import { useWallpaper, WallpaperBackdrop } from './home/Wallpaper';
import { SyncStatus } from './sync/SyncStatus';

const SIDE = 'min-[1280px]:absolute min-[1280px]:w-[300px]';

export function Home() {
  const clock = clockStore.use();
  const now = useClockTime(clock);
  const focusing = isFocusing(timerStore.use());
  const hidden = hiddenStore.use().hidden;
  const { hideHome } = timerOptions.use();
  const alone = hidden || (hideHome && focusing);
  // Every hook runs on every render, whatever is shown.
  const { home: calendarOnHome } = calendarOptions.use();
  const calendarPinned = !alone && calendarOnHome === 'always';
  const wallpaper = useWallpaper();
  const home = homeStore.use();
  const panelOn = usePanelOn();
  const on: Record<HomeWidget, boolean> = {
    clock: home.clock,
    search: home.search,
    glance: home.glance,
    dayArc: clock.dayArc,
    ai: aiOptions.use().onHome,
    quotes: quoteOptions.use().onHome,
    bookmarks: bookmarkOptions.use().onHome,
    wallpaper: !!wallpaper,
  };
  // Home is also the page for an unknown address, so the search is read loosely.
  const { arrange } = useSearch({ strict: false }) as { arrange?: boolean };
  const arranging = !!arrange && !alone;
  const scale = CLOCK_SIZES[clock.size] ?? 1;
  const stage = clock.arcHideFocus && focusing ? { ...clock, dayArc: false } : clock;
  const showClock = on.clock || alone;

  // A calendar that is always open takes the right side, so the right column's panels join the left one.
  const shown = (column: Column) => (alone ? [] : home[column].filter(panelOn));
  const left = calendarPinned ? [...shown('left'), ...shown('right')] : shown('left');
  const right = calendarPinned ? [] : shown('right');
  const center = shown('center');
  const columns: Column[] = calendarPinned ? ['left', 'center'] : ['left', 'center', 'right'];
  const leftRoom = left.length > 0 || arranging;
  const rightRoom = right.length > 0 || (arranging && !calendarPinned);

  const panel = (p: Panel) => (
    <Slot
      arranging={arranging}
      id={`panel-${p}`}
      name={PANELS[p].name}
      hide={() => unpinPanel(p)}
      drag={{ kind: 'panel', id: p }}
      onArrow={(key) => panelArrow(p, key, columns)}
    >
      <PinnedPanel panel={p} />
    </Slot>
  );

  const inCorner = (corner: Corner): ReactNode => {
    const widget = (Object.keys(home.corners) as CornerWidget[]).find((w) => home.corners[w] === corner);
    if (alone || !widget || !on[widget]) return null;
    const drawn = {
      ai: <AiLinks above={corner === 'bottom-left'} />,
      quotes: <HomeQuote align={corner === 'top-right' ? 'right' : 'left'} />,
      bookmarks: <Bookmarks below={corner !== 'bottom-left'} />,
    }[widget];
    return (
      <Slot
        arranging={arranging}
        id={widget}
        name={CORNER_WIDGET_NAMES[widget]}
        hide={() => setWidget(widget, false)}
        drag={{ kind: 'corner', id: widget }}
        onArrow={(key) => cornerArrow(widget, key)}
      >
        {drawn}
      </Slot>
    );
  };

  return (
    // The clock and the search bar below it (496 tall together at the usual size) are centred 40% of the way down.
    <main
      id="main"
      data-glass={wallpaper ? '' : undefined}
      style={{ paddingTop: `max(92px, calc(40dvh - ${Math.round(180 * scale + 68)}px))` }}
      className="relative flex min-h-dvh flex-col overflow-x-clip px-8 pb-6"
    >
      <h1 className="sr-only">
        <time dateTime={now.toISOString()}>
          {formatMinutes(now.getHours() * 60 + now.getMinutes(), clock.hour24)}, {formatDate(now)}
        </time>
      </h1>
      {wallpaper && <WallpaperBackdrop url={wallpaper} />}
      {!alone && (
        <>
          <CornerZone corner="top-left" arranging={arranging} className="absolute top-7 left-8 z-10 max-w-[45%]">
            {inCorner('top-left')}
          </CornerZone>
          <CornerZone corner="top-right" arranging={arranging} className="absolute top-[30px] right-8 z-10 flex max-w-[min(460px,45%)] justify-end">
            {inCorner('top-right')}
          </CornerZone>
        </>
      )}
      {/* Panels beside the clock push it in from both sides, so it stays in the middle. */}
      <div className={calendarPinned ? `min-[1280px]:mr-[356px] ${leftRoom ? 'min-[1280px]:ml-[332px]' : ''}` : leftRoom || rightRoom ? 'min-[1280px]:mx-[332px]' : ''}>
        {(showClock || stage.dayArc) && (
          <div className="mx-auto mb-8 w-full" style={{ maxWidth: 1000 * scale }}>
            <ClockStage
              clock={stage}
              now={now}
              face={showClock}
              around={(face) => (
                <Slot arranging={arranging} id="clock" name="the clock" hide={() => setWidget('clock', false)}>
                  {face}
                </Slot>
              )}
            />
          </div>
        )}
        {!alone && on.search && (
          <Slot arranging={arranging} id="search" name="search" hide={() => setWidget('search', false)} className="mx-auto w-full max-w-[680px]">
            <SearchBar />
          </Slot>
        )}
        <div className="mt-6">
          <Slot arranging={arranging && on.glance} id="glance" name="the glance line" hide={() => setWidget('glance', false)} className="mx-auto w-fit">
            <Glance alone={alone} on={on.glance} arranging={arranging} />
          </Slot>
        </div>
        <PanelColumn column="center" panels={center} arranging={arranging} className="mx-auto mt-8 w-full max-w-[680px]" render={panel} />
      </div>
      {/* Beside the clock on a wide window; under it, side by side, on a narrow one. */}
      <div className="mx-auto mt-8 grid w-full max-w-[680px] gap-4 empty:hidden sm:grid-cols-2 min-[1280px]:contents">
        <PanelColumn column="left" panels={left} arranging={arranging} className={`${SIDE} min-[1280px]:top-24 min-[1280px]:left-8`} render={panel} />
        {!calendarPinned && (
          <PanelColumn column="right" panels={right} arranging={arranging} className={`${SIDE} min-[1280px]:top-[110px] min-[1280px]:right-8`} render={panel} />
        )}
      </div>
      {!alone && (
        <div className="mt-auto flex items-end justify-between gap-6 pt-6">
          <CornerZone corner="bottom-left" arranging={arranging} className="min-w-0 pb-2">
            {inCorner('bottom-left')}
          </CornerZone>
          <div className="ml-auto flex shrink-0 items-center gap-5">
            <SyncStatus />
            <Dock />
          </div>
        </div>
      )}
      {arranging && (
        <ArrangeBar
          hidden={(Object.keys(on) as HomeWidget[]).filter((w) => w !== 'wallpaper' && !on[w])}
          panels={(Object.keys(PANELS) as Panel[]).filter((p) => panelOn(p) && !pinnedPanels(home).includes(p))}
        />
      )}
      <FolderAccess />
    </main>
  );
}
