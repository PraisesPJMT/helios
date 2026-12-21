import { createHashHistory, createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router';
import { useLayoutEffect } from 'react';
import { Home } from './components/Home';
import { AiLinksPage } from './components/settings/AiLinksPage';
import { AppearancePage } from './components/settings/AppearancePage';
import { BookmarksPage } from './components/settings/BookmarksPage';
import { ClockPage } from './components/settings/ClockPage';
import { QuotesPage } from './components/settings/QuotesPage';
import { SearchEnginesPage } from './components/settings/SearchEnginesPage';
import { SettingsShell } from './components/settings/SettingsShell';
import { Toaster } from './components/ui/Toaster';
import { appearanceStore, applyAppearance } from './lib/appearance';
import { useTheme } from './lib/use-theme';

function Root() {
  const appearance = appearanceStore.use();
  const theme = useTheme();
  useLayoutEffect(() => applyAppearance(appearance, theme), [appearance, theme]);
  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
}

const root = createRootRoute({ component: Root, notFoundComponent: Home });
const home = createRoute({ getParentRoute: () => root, path: '/', component: Home });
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

export const router = createRouter({
  routeTree: root.addChildren([home, settings.addChildren([settingsIndex, appearance, clock, search, ai, bookmarks, quotes])]),
  // Extension pages have no server, so the route lives after the #.
  history: createHashHistory(),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
