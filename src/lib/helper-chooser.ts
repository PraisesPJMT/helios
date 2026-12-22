import { useSyncExternalStore } from 'react';
import { askPermission } from './helper';

/**
 * Choosing a folder in Firefox. There is no folder window there, so the page shows its own:
 * first to get the helper if it is missing, then to name the folder.
 */
export interface Choosing {
  /** "Helios" picks Documents/Helios with no questions, as first run offers. */
  inside?: string;
  done: (chosen: boolean) => void;
}

let choosing: Choosing | undefined;
const listeners = new Set<() => void>();
const set = (c: Choosing | undefined) => {
  choosing = c;
  listeners.forEach((l) => l());
};
export const useChoosing = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => choosing,
  );

/** Call it straight from a click: Firefox asks for the permission first. Settles once the person is done. */
export async function chooseWithHelper(inside?: string): Promise<boolean> {
  if (!(await askPermission())) return false;
  choosing?.done(false);
  return new Promise((resolve) =>
    set({
      inside,
      done: (chosen) => {
        set(undefined);
        resolve(chosen);
      },
    }),
  );
}
