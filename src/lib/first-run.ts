import { createStore } from './store';

/** False from a new install until first run is finished or skipped. Kept on this computer, so a new browser joining sync still gets it. */
export const firstRunStore = createStore('helios:first-run', { done: true });

/** Runs before anything is saved: a browser where Helios has kept nothing is a new install. */
export function noticeNewInstall(storage: Pick<Storage, 'length' | 'key'> = localStorage) {
  for (let i = 0; i < storage.length; i++) if (storage.key(i)?.startsWith('helios:')) return;
  firstRunStore.set({ done: false });
}

/** "Good morning" until noon, then afternoon until six, then evening. */
export function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}
