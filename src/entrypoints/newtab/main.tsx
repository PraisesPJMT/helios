import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { activeTheme, appearanceStore, applyAppearance, placeStore, switchStore } from '@/lib/appearance';
import { noticeNewInstall } from '@/lib/first-run';
import { router } from '@/router';
import '@/styles/app.css';

// Before anything is saved, which would make a new install look used.
noticeNewInstall();

// Before React starts, so the first paint already has the right theme.
const appearance = appearanceStore.get();
const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;
applyAppearance(appearance, activeTheme(appearance, new Date(), systemDark, placeStore.get().place, undefined, switchStore.get().while));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
