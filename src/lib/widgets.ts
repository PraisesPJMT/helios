import { calendarOptions } from './calendar';
import { clockStore } from './clock';
import { deskOptions } from './desk';
import { aiOptions, bookmarkOptions } from './lists';
import { quoteOptions } from './quotes';
import { createStore } from './store';
import { toolStore } from './tools';
import { wallpaperStore } from './wallpaper';

/** Panels that can be pinned to Home, beside or under the clock. */
export const PANELS = {
  month: { name: 'Month', detail: 'This month, with a dot on busy days' },
  agenda: { name: 'Today', detail: 'The day’s events and alarms' },
  tasks: { name: 'Tasks', detail: 'What is left today, to tick off' },
  pulls: { name: 'Pull requests', detail: 'Yours, with their checks' },
  servers: { name: 'Local servers', detail: 'What runs on your ports' },
  note: { name: 'Quick note', detail: 'A scratch note, saved as you type' },
} as const;
export type Panel = keyof typeof PANELS;
export type Column = 'left' | 'center' | 'right';
export const COLUMNS: Column[] = ['left', 'center', 'right'];
export type Layout = Record<Column, Panel[]>;

/** Three corners of Home; the fourth holds the dock. */
export type Corner = 'top-left' | 'top-right' | 'bottom-left';
export type CornerWidget = 'ai' | 'quotes' | 'bookmarks';
export const CORNER_NAMES: Record<Corner, string> = { 'top-left': 'top left', 'top-right': 'top right', 'bottom-left': 'bottom left' };

/** What Home shows that has no store of its own, and where things sit. */
export const homeStore = createStore('helios:home', {
  clock: true,
  search: true,
  glance: true,
  left: [] as Panel[],
  center: [] as Panel[],
  right: [] as Panel[],
  corners: { ai: 'top-left', quotes: 'top-right', bookmarks: 'bottom-left' } as Record<CornerWidget, Corner>,
});

const layoutOf = (home: Layout): Layout => ({ left: [...home.left], center: [...home.center], right: [...home.right] });
export const pinned = (home: Layout) => COLUMNS.flatMap((c) => home[c]);

/** Puts a panel at a place in a column, taking it from wherever it was. Without an index it goes last. */
export function placePanel(home: Layout, panel: Panel, column: Column, index?: number): Layout {
  const next = layoutOf(home);
  for (const c of COLUMNS) next[c] = next[c].filter((p) => p !== panel);
  const list = next[column];
  list.splice(Math.max(0, Math.min(index ?? list.length, list.length)), 0, panel);
  return next;
}

/** A new panel goes to the shorter side column; the quick note goes under the search bar. */
export function pinPanel(panel: Panel) {
  const home = homeStore.get();
  if (pinned(home).includes(panel)) return;
  const column: Column = panel === 'note' ? 'center' : home.left.length <= home.right.length ? 'left' : 'right';
  homeStore.set(placePanel(home, panel, column));
}
export const unpinPanel = (panel: Panel) => {
  const home = layoutOf(homeStore.get());
  homeStore.set({ left: home.left.filter((p) => p !== panel), center: home.center.filter((p) => p !== panel), right: home.right.filter((p) => p !== panel) });
};
export const movePanel = (panel: Panel, column: Column, index?: number) => homeStore.set(placePanel(homeStore.get(), panel, column, index));

/** Moves a corner widget to another corner; whatever was there takes its old place. */
export function moveToCorner(corners: Record<CornerWidget, Corner>, widget: CornerWidget, corner: Corner): Record<CornerWidget, Corner> {
  const there = (Object.keys(corners) as CornerWidget[]).find((w) => corners[w] === corner);
  return { ...corners, ...(there && { [there]: corners[widget] }), [widget]: corner };
}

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
  homeStore.set({ left: [], center: [], right: [], corners: { ai: 'top-left', quotes: 'top-right', bookmarks: 'bottom-left' } });
}

/** Leaves the clock and the search bar, so Home is still of use. */
export const STAYS_ON: Widget[] = ['clock', 'search'];

export function turnEverythingOff() {
  for (const w of ALL) setWidget(w, STAYS_ON.includes(w));
  homeStore.set({ left: [], center: [], right: [] });
}

/** Whether the page shows what a fresh install shows. */
export function isDefault(on: Record<Widget, boolean>, calendarHome: string, home = homeStore.get()) {
  const { ai, quotes, bookmarks } = home.corners;
  return (
    ALL.every((w) => on[w] === (w !== 'wallpaper')) &&
    calendarHome === 'hover' &&
    pinned(home).length === 0 &&
    ai === 'top-left' && quotes === 'top-right' && bookmarks === 'bottom-left'
  );
}
