import { calendarOptions } from './calendar';
import { clockStore } from './clock';
import { deskOptions } from './desk';
import { aiOptions, bookmarkOptions } from './lists';
import { quoteOptions } from './quotes';
import { createStore } from './store';
import { toolStore } from './tools';
import { wallpaperStore } from './wallpaper';

/** What Home shows that has no store of its own. */
export const homeStore = createStore('helios:home', { clock: true, search: true, glance: true });

export type HomeWidget = 'clock' | 'dayArc' | 'search' | 'ai' | 'quotes' | 'bookmarks' | 'glance' | 'wallpaper';
export type DockWidget = 'calendar' | 'notes' | 'ideas' | 'tasks' | 'timer' | 'desk' | 'status';
export type Widget = HomeWidget | DockWidget;

/** Every switch on the Widgets page, read from the store that owns it. */
export function widgetsOn(): Record<Widget, boolean> {
  const home = homeStore.get();
  const tools = toolStore.get();
  return {
    clock: home.clock,
    dayArc: clockStore.get().dayArc,
    search: home.search,
    ai: aiOptions.get().onHome,
    quotes: quoteOptions.get().onHome,
    bookmarks: bookmarkOptions.get().onHome,
    glance: home.glance,
    wallpaper: wallpaperStore.get().kind !== 'none',
    calendar: calendarOptions.get().home !== 'off',
    ...tools,
    status: deskOptions.get().status,
  };
}

export function setWidget(widget: Widget, on: boolean) {
  switch (widget) {
    case 'clock':
    case 'search':
    case 'glance':
      return homeStore.set({ [widget]: on });
    case 'dayArc':
      return clockStore.set({ dayArc: on });
    case 'ai':
      return aiOptions.set({ onHome: on });
    case 'quotes':
      return quoteOptions.set({ onHome: on });
    case 'bookmarks':
      return bookmarkOptions.set({ onHome: on });
    case 'wallpaper':
      // Turned back on, it starts with the picture Helios has; the dialog in Appearance picks another.
      if (on !== (wallpaperStore.get().kind !== 'none')) wallpaperStore.set({ kind: on ? 'ridgeline' : 'none' });
      return;
    case 'calendar':
      if (on !== (calendarOptions.get().home !== 'off')) calendarOptions.set({ home: on ? 'hover' : 'off' });
      return;
    case 'status':
      return deskOptions.set({ status: on });
    default:
      return toolStore.set({ [widget]: on });
  }
}

/** Everything the page can change, as it is now, so a whole change can be undone. */
export function snapshot() {
  return {
    home: homeStore.get(),
    dayArc: clockStore.get().dayArc,
    ai: aiOptions.get().onHome,
    quotes: quoteOptions.get().onHome,
    bookmarks: bookmarkOptions.get().onHome,
    wallpaper: wallpaperStore.get().kind,
    calendar: calendarOptions.get().home,
    tools: toolStore.get(),
    status: deskOptions.get().status,
  };
}
export type Snapshot = ReturnType<typeof snapshot>;

export function restore(s: Snapshot) {
  homeStore.set(s.home);
  clockStore.set({ dayArc: s.dayArc });
  aiOptions.set({ onHome: s.ai });
  quoteOptions.set({ onHome: s.quotes });
  bookmarkOptions.set({ onHome: s.bookmarks });
  wallpaperStore.set({ kind: s.wallpaper });
  calendarOptions.set({ home: s.calendar });
  toolStore.set(s.tools);
  deskOptions.set({ status: s.status });
}

const ALL: Widget[] = ['clock', 'dayArc', 'search', 'ai', 'quotes', 'bookmarks', 'glance', 'wallpaper', 'calendar', 'notes', 'ideas', 'tasks', 'timer', 'desk', 'status'];

/** As Helios starts: everything on but the wallpaper, and the calendar opening on hover. */
export function resetWidgets() {
  for (const w of ALL) setWidget(w, w !== 'wallpaper');
  calendarOptions.set({ home: 'hover' });
}

/** Leaves the clock and the search bar, so Home is still of use. */
export const STAYS_ON: Widget[] = ['clock', 'search'];

export function turnEverythingOff() {
  for (const w of ALL) setWidget(w, STAYS_ON.includes(w));
}

/** Whether the page shows what a fresh install shows. */
export function isDefault(on: Record<Widget, boolean>, calendarHome: string) {
  return ALL.every((w) => on[w] === (w !== 'wallpaper')) && calendarHome === 'hover';
}
