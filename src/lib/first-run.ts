import { createStore } from './store';

/** False from a new install until first run is finished or skipped. Kept on this computer, so a new browser joining sync still gets it. */
export const firstRunStore = createStore('helios:first-run', { done: true });

/** Marks Helios leaves on its own, which say nothing about whether someone used it (`BOOKMARKS_ADDED` in lists.ts). */
const NOT_USE = new Set(['helios:bookmarks-added']);

/** Runs before anything is saved: a browser where Helios has kept nothing is a new install. */
export function noticeNewInstall(storage: Pick<Storage, 'length' | 'key'> = localStorage) {
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith('helios:') && !NOT_USE.has(key)) return;
  }
  firstRunStore.set({ done: false });
}

/** "Good morning" until noon, then afternoon until six, then evening. */
export function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}
