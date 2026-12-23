import { HelperChooser } from './components/folder/HelperChooser';
import { createHashHistory, createRootRoute, createRoute, createRouter, lazyRouteComponent, Outlet, redirect } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useLayoutEffect } from 'react';
import { CalendarPage } from './components/calendar/CalendarPage';
import { DeskPage } from './components/desk/DeskPage';
import { FirstRun } from './components/first-run/FirstRun';
import { Palette } from './components/palette/Palette';
import { useShortcuts } from './components/palette/use-shortcuts';
import { ShortcutHelp } from './components/shortcuts/ShortcutHelp';
import { Home } from './components/Home';
import { AiLinksPage } from './components/settings/AiLinksPage';
import { AppearancePage } from './components/settings/AppearancePage';
import { BookmarksPage } from './components/settings/BookmarksPage';
import { CalendarSettingsPage } from './components/settings/CalendarSettingsPage';
import { ClockPage } from './components/settings/ClockPage';
import { DeskSettingsPage } from './components/settings/DeskSettingsPage';
import { QuotesPage } from './components/settings/QuotesPage';
import { SearchEnginesPage } from './components/settings/SearchEnginesPage';
import { SettingsShell } from './components/settings/SettingsShell';
import { ShortcutsPage } from './components/settings/ShortcutsPage';
import { SnippetsPage } from './components/settings/SnippetsPage';
import { StoragePage } from './components/settings/StoragePage';
import { TimerSettingsPage } from './components/settings/TimerSettingsPage';
import { WidgetsPage } from './components/settings/WidgetsPage';
import { IdeasPage } from './components/ideas/IdeasPage';
import { TasksPage } from './components/tasks/TasksPage';
import { RingingOverlay } from './components/timer/RingingCards';
import { TimerPage } from './components/timer/TimerPage';
import { Announcer } from './components/ui/Announcer';
import { SkipLink } from './components/ui/SkipLink';
import { Toaster } from './components/ui/Toaster';
import { appearanceStore, applyAppearance, applyColours } from './lib/appearance';
import { firstRunStore } from './lib/first-run';
import { watchFolder } from './lib/folder';
import { addBookmarksOnce } from './lib/lists';
import { watchSync } from './lib/services';
import { queryClient, useDeskWatch } from './lib/use-desk';
import { useReminders } from './lib/use-reminders';
import { useThemeFade } from './lib/use-theme';

function Root() {
  const appearance = appearanceStore.use();
  const { theme, fade } = useThemeFade();
  useLayoutEffect(() => applyAppearance(appearance, theme), [appearance, theme]);
  // Colours picked by hex, and day and night blending for half an hour after the schedule changes.
  useLayoutEffect(() => applyColours(appearance, theme, fade), [appearance, theme, fade?.from, fade?.to, fade && Math.round(fade.progress * 100)]);
  useReminders();
  useEffect(watchFolder, []);
  useEffect(watchSync, []);
  useEffect(() => void addBookmarksOnce().catch(console.error), []);
  useShortcuts();
  return (
    <QueryClientProvider client={queryClient}>
      <SkipLink />
      <DeskWatch />
      <Outlet />
      <RingingOverlay />
      <Palette />
      <ShortcutHelp />
      <HelperChooser />
      <Toaster />
      <Announcer />
    </QueryClientProvider>
  );
}

/** Alerts for failed checks, and tasks closed when their pull request merges. */
function DeskWatch() {
  useDeskWatch();
  return null;
}

const root = createRootRoute({ component: Root, notFoundComponent: Home });
const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  component: Home,
  // "Arrange on Home" outlines each widget so it can be hidden.
  validateSearch: ({ arrange }): { arrange?: boolean } => (arrange === true || arrange === 'true' ? { arrange: true } : {}),
  // A new install starts with first run.
  beforeLoad: () => {
    if (!firstRunStore.get().done) throw redirect({ to: '/welcome', replace: true });
  },
});
const welcome = createRoute({ getParentRoute: () => root, path: '/welcome', component: FirstRun });
const calendar = createRoute({
  getParentRoute: () => root,
  path: '/calendar',
  component: CalendarPage,
  // The day to show beside the month, as in "2026-12-22".
  validateSearch: ({ day }): { day?: string } => (typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) ? { day } : {}),
});
const notes = createRoute({
  getParentRoute: () => root,
  path: '/notes',
  // The editor is large, and most new tabs never need it.
  component: lazyRouteComponent(() => import('./components/notes/NotesPage'), 'NotesPage'),
  validateSearch: ({ note }): { note?: string } => (typeof note === 'string' ? { note } : {}),
});
const tasks = createRoute({ getParentRoute: () => root, path: '/tasks', component: TasksPage, validateSearch: ({ task }): { task?: string } => (typeof task === 'string' ? { task } : {}) });
const ideas = createRoute({
  getParentRoute: () => root,
  path: '/ideas',
  component: IdeasPage,
  // A board's id, or "new" for a new one.
  validateSearch: ({ board }): { board?: string } => (typeof board === 'string' ? { board } : {}),
});
const timer = createRoute({ getParentRoute: () => root, path: '/timer', component: TimerPage });
const desk = createRoute({
  getParentRoute: () => root,
  path: '/desk',
  component: DeskPage,
  // A quick tool to open, as in "JSON".
  validateSearch: ({ tool }): { tool?: string } => (typeof tool === 'string' ? { tool } : {}),
});
const settings = createRoute({ getParentRoute: () => root, path: '/settings', component: SettingsShell });
const settingsIndex = createRoute({
  getParentRoute: () => settings,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/settings/appearance', replace: true });
  },
});
const appearance = createRoute({ getParentRoute: () => settings, path: '/appearance', component: AppearancePage });
const clock = createRoute({ getParentRoute: () => settings, path: '/clock', component: ClockPage });
const widgets = createRoute({ getParentRoute: () => settings, path: '/widgets', component: WidgetsPage });
const search = createRoute({ getParentRoute: () => settings, path: '/search-engines', component: SearchEnginesPage });
const ai = createRoute({ getParentRoute: () => settings, path: '/ai-links', component: AiLinksPage });
const bookmarks = createRoute({ getParentRoute: () => settings, path: '/bookmarks', component: BookmarksPage });
const quotes = createRoute({ getParentRoute: () => settings, path: '/quotes', component: QuotesPage });
const calendarSettings = createRoute({ getParentRoute: () => settings, path: '/calendar', component: CalendarSettingsPage });
const deskSettings = createRoute({ getParentRoute: () => settings, path: '/desk', component: DeskSettingsPage });
const snippets = createRoute({ getParentRoute: () => settings, path: '/desk/snippets', component: SnippetsPage });
const shortcuts = createRoute({ getParentRoute: () => settings, path: '/shortcuts', component: ShortcutsPage });
const storage = createRoute({ getParentRoute: () => settings, path: '/storage', component: StoragePage });
const timerSettings = createRoute({ getParentRoute: () => settings, path: '/timer', component: TimerSettingsPage });

export const router = createRouter({
  routeTree: root.addChildren([
    home,
    welcome,
    calendar,
    ideas,
    notes,
    tasks,
    timer,
    desk,
    settings.addChildren([settingsIndex, appearance, clock, widgets, search, ai, bookmarks, quotes, calendarSettings, timerSettings, deskSettings, snippets, storage, shortcuts]),
  ]),
  // Extension pages have no server, so the route lives after the #.
  history: createHashHistory(),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
