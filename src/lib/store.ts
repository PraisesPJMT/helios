import { useSyncExternalStore } from 'react';

/**
 * Settings kept in localStorage: it is synchronous, so the right theme and clock are there
 * for the first paint. Every open Helios tab follows a change made in another one.
 * `migrate` brings settings saved by an older version up to date.
 */
export function createStore<T extends object>(
  key: string,
  fallback: T,
  migrate: (saved: object) => object = (saved) => saved,
) {
  let value: T | undefined;
  const listeners = new Set<() => void>();

  const read = (): T => {
    try {
      return { ...fallback, ...migrate(JSON.parse(localStorage.getItem(key) ?? '{}')) };
    } catch {
      return fallback;
    }
  };
  const get = () => (value ??= read());
  const set = (patch: Partial<T>) => {
    value = { ...get(), ...patch };
    localStorage.setItem(key, JSON.stringify(value));
    listeners.forEach((l) => l());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== key && e.key !== null) return;
    value = undefined;
    listeners.forEach((l) => l());
  };
  const subscribe = (listener: () => void) => {
    if (listeners.size === 0) addEventListener('storage', onStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) removeEventListener('storage', onStorage);
    };
  };

  return { get, set, use: () => useSyncExternalStore(subscribe, get) };
}
