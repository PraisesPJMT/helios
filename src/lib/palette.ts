import { useSyncExternalStore } from 'react';

// ---- Whether it is open. Every tab has its own.

let state: { open: boolean; text: string; help: boolean } = { open: false, text: '', help: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
export const openPalette = (text = '') => set({ open: true, text, help: false });
export const closePalette = () => set({ open: false });
export const togglePalette = () => (state.open ? closePalette() : openPalette());
export const openShortcutHelp = () => set({ help: true, open: false });
export const closeShortcutHelp = () => set({ help: false });
export const usePalette = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  }, () => state);

// ---- Matching

const words = (text: string) => text.toLowerCase().split(/[\s,.:;"“”()/-]+/).filter(Boolean);

/** Every typed word starts a word of the name or its other words. "dark" finds "Switch day and night". */
export function matches(typed: string, name: string, also: string[] = []): boolean {
  const wanted = words(typed);
  if (wanted.length === 0) return false;
  const have = [...words(name), ...also.flatMap(words)];
  return wanted.every((w) => have.some((h) => h.startsWith(w)));
}

/** What the typed words ask for, beyond finding things. */
export type Intent =
  | { kind: 'focus'; minutes?: number }
  | { kind: 'task'; text: string }
  | { kind: 'note'; title: string }
  | { kind: 'uuid' };

const LONGEST_FOCUS = 240;

export function readIntents(text: string): Intent[] {
  const typed = text.trim();
  const intents: Intent[] = [];
  const focus = /^(?:focus|pomodoro)(?:\s+(\d{1,3}))?(?:\s*m(?:in(?:utes?)?)?)?$/i.exec(typed);
  if (focus) {
    const minutes = focus[1] ? Number(focus[1]) : undefined;
    if (minutes === undefined || (minutes >= 1 && minutes <= LONGEST_FOCUS)) intents.push({ kind: 'focus', minutes });
  }
  const note = /^note\s+(.+)$/is.exec(typed);
  if (note) intents.push({ kind: 'note', title: note[1]!.trim() });
  if (/^uuid$/i.test(typed)) intents.push({ kind: 'uuid' });
  // Anything else could be a task. "todo" and "task" in front make sure of it.
  const task = /^(?:todo|task)\s+(.+)$/is.exec(typed)?.[1]?.trim() ?? (intents.length === 0 && typed.length >= 2 ? typed : undefined);
  if (task) intents.push({ kind: 'task', text: task });
  return intents;
}
