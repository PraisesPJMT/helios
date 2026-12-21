import { createHashHistory, createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router';
import { useLayoutEffect } from 'react';
import { Home } from './components/Home';
import { AppearancePage } from './components/settings/AppearancePage';
import { ClockPage } from './components/settings/ClockPage';
import { SettingsShell } from './components/settings/SettingsShell';
import { appearanceStore, applyAppearance } from './lib/appearance';
import { useTheme } from './lib/use-theme';

function Root() {
  const appearance = appearanceStore.use();
  const theme = useTheme();
  useLayoutEffect(() => applyAppearance(appearance, theme), [appearance, theme]);
  return <Outlet />;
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

export const router = createRouter({
  routeTree: root.addChildren([home, settings.addChildren([settingsIndex, appearance, clock])]),
  // Extension pages have no server, so the route lives after the #.
  history: createHashHistory(),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
