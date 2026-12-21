import { createHashHistory, createRootRoute, createRoute, createRouter, lazyRouteComponent, Outlet, redirect } from '@tanstack/react-router';
import { useEffect, useLayoutEffect } from 'react';
import { CalendarPage } from './components/calendar/CalendarPage';
import { Home } from './components/Home';
import { AiLinksPage } from './components/settings/AiLinksPage';
import { AppearancePage } from './components/settings/AppearancePage';
import { BookmarksPage } from './components/settings/BookmarksPage';
import { CalendarSettingsPage } from './components/settings/CalendarSettingsPage';
import { ClockPage } from './components/settings/ClockPage';
import { QuotesPage } from './components/settings/QuotesPage';
import { SearchEnginesPage } from './components/settings/SearchEnginesPage';
import { SettingsShell } from './components/settings/SettingsShell';
import { StoragePage } from './components/settings/StoragePage';
import { TimerSettingsPage } from './components/settings/TimerSettingsPage';
import { IdeasPage } from './components/ideas/IdeasPage';
import { TasksPage } from './components/tasks/TasksPage';
import { RingingOverlay } from './components/timer/RingingCards';
import { TimerPage } from './components/timer/TimerPage';
import { Toaster } from './components/ui/Toaster';
import { appearanceStore, applyAppearance } from './lib/appearance';
import { watchFolder } from './lib/folder';
import { watchSync } from './lib/services';
import { useReminders } from './lib/use-reminders';
import { useTheme } from './lib/use-theme';

function Root() {
  const appearance = appearanceStore.use();
  const theme = useTheme();
  useLayoutEffect(() => applyAppearance(appearance, theme), [appearance, theme]);
  useReminders();
  useEffect(watchFolder, []);
  useEffect(watchSync, []);
  return (
    <>
      <Outlet />
      <RingingOverlay />
      <Toaster />
    </>
  );
}

const root = createRootRoute({ component: Root, notFoundComponent: Home });
const home = createRoute({ getParentRoute: () => root, path: '/', component: Home });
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
const search = createRoute({ getParentRoute: () => settings, path: '/search-engines', component: SearchEnginesPage });
const ai = createRoute({ getParentRoute: () => settings, path: '/ai-links', component: AiLinksPage });
const bookmarks = createRoute({ getParentRoute: () => settings, path: '/bookmarks', component: BookmarksPage });
const quotes = createRoute({ getParentRoute: () => settings, path: '/quotes', component: QuotesPage });
const calendarSettings = createRoute({ getParentRoute: () => settings, path: '/calendar', component: CalendarSettingsPage });
const storage = createRoute({ getParentRoute: () => settings, path: '/storage', component: StoragePage });
const timerSettings = createRoute({ getParentRoute: () => settings, path: '/timer', component: TimerSettingsPage });

export const router = createRouter({
  routeTree: root.addChildren([
    home,
    calendar,
    ideas,
    notes,
    tasks,
    timer,
    settings.addChildren([settingsIndex, appearance, clock, search, ai, bookmarks, quotes, calendarSettings, timerSettings, storage]),
  ]),
  // Extension pages have no server, so the route lives after the #.
  history: createHashHistory(),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
