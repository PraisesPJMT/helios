import { createStore } from './store';

/**
 * A shortcut is one or two steps, written "Mod+K", "Shift+D" or "G H". Mod is ⌘ on a Mac
 * and Ctrl elsewhere, so a shortcut means the same on every computer that syncs it.
 */
export const SHORTCUTS = {
  palette: { group: 'go', name: 'Search and commands', keys: 'Mod+K' },
  home: { group: 'go', name: 'Home', keys: 'G H' },
  calendar: { group: 'go', name: 'Calendar', keys: 'G C' },
  notes: { group: 'go', name: 'Notes', keys: 'G N' },
  ideas: { group: 'go', name: 'Ideas', keys: 'G I' },
  tasks: { group: 'go', name: 'Tasks', keys: 'G T' },
  timer: { group: 'go', name: 'Timer and alarms', keys: 'G A' },
  desk: { group: 'go', name: 'Developer desk', keys: 'G D' },
  settings: { group: 'go', name: 'Settings', keys: 'Mod+,' },
  newNote: { group: 'do', name: 'New note', keys: 'N' },
  newTask: { group: 'do', name: 'New task', keys: 'T' },
  focus: { group: 'do', name: 'Start or pause timer', keys: 'Space' },
  quote: { group: 'do', name: 'Next quote', keys: 'Q' },
  dayNight: { group: 'do', name: 'Switch day and night', keys: 'Shift+D' },
  hide: { group: 'do', name: 'Hide everything', keys: 'Shift+H' },
  help: { group: 'do', name: 'Show all shortcuts', keys: '?' },
} as const satisfies Record<string, { group: 'go' | 'do'; name: string; keys: string }>;

export type ShortcutId = keyof typeof SHORTCUTS;
export const SHORTCUT_IDS = Object.keys(SHORTCUTS) as ShortcutId[];

/** Only the ones changed from the defaults. An empty string turns one off. */
export const shortcutStore = createStore<Partial<Record<ShortcutId, string>>>('helios:shortcuts', {});

export const keysOf = (id: ShortcutId, changed: Partial<Record<ShortcutId, string>>) => changed[id] ?? SHORTCUTS[id].keys;

export const isMac = () => /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

interface KeyEventLike {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta', 'OS', 'AltGraph', 'CapsLock', 'Dead', 'Unidentified'];

/** The step a key press makes, or undefined for a modifier pressed alone. */
export function stepOf(e: KeyEventLike, mac = isMac()): string | undefined {
  if (MODIFIERS.includes(e.key)) return undefined;
  // The key's place, not what it types, so Alt and other layouts still give the letter.
  const letter = /^Key([A-Z])$/.exec(e.code)?.[1] ?? /^Digit(\d)$/.exec(e.code)?.[1];
  const base = letter ?? (e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key);
  // "?" already says Shift was held.
  const shiftShows = letter !== undefined || base.length > 1;
  const parts = [
    (mac ? e.metaKey : e.ctrlKey) && 'Mod',
    mac && e.ctrlKey && 'Ctrl',
    e.altKey && 'Alt',
    e.shiftKey && shiftShows && 'Shift',
    base,
  ];
  return parts.filter(Boolean).join('+');
}

export const stepsOf = (keys: string) => (keys ? keys.split(' ') : []);
export const hasModifier = (step: string) => /^(Mod|Ctrl|Alt)\+/.test(step);

const NAMES: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Enter: '↵' };

/** How keys are written on a key cap: "⌘ K", "Ctrl K", "G H". */
export function keysText(keys: string, mac = isMac()): string {
  return stepsOf(keys)
    .map((step) => step.split('+').map((p) => (p === 'Mod' ? (mac ? '⌘' : 'Ctrl') : (NAMES[p] ?? p))).join(' '))
    .join(' ');
}

/** Browsers keep these for themselves, so a page never hears them. */
const BROWSER = ['Mod+T', 'Mod+N', 'Mod+W', 'Mod+Q', 'Mod+L', 'Mod+R', 'Mod+Tab', 'Mod+Shift+T', 'Mod+Shift+N', 'Mod+Shift+W'];

/** What is wrong with these keys for this shortcut, or null. */
export function keysProblem(id: ShortcutId, keys: string, changed: Partial<Record<ShortcutId, string>>, mac = isMac()): string | null {
  const steps = stepsOf(keys);
  if (steps.length === 0) return null;
  const alone = steps.find((s) => ['Escape', 'Tab', 'Enter'].includes(s));
  if (alone) return `${keysText(alone, mac)} is kept for moving around. Press other keys.`;
  const kept = steps.find((s) => BROWSER.includes(s));
  if (kept) return `Your browser keeps ${keysText(kept, mac)} for itself. Press other keys.`;
  for (const other of SHORTCUT_IDS) {
    if (other === id) continue;
    const theirs = stepsOf(keysOf(other, changed));
    if (theirs.length === 0) continue;
    const short = Math.min(theirs.length, steps.length);
    // "G" would hide "G H": one would never be reached.
    if (theirs.slice(0, short).join(' ') === steps.slice(0, short).join(' ')) {
      return `${SHORTCUTS[other].name} uses ${keysText(theirs.join(' '), mac)}. Press other keys, or change that one first.`;
    }
  }
  return null;
}

/** How long the second key of "G H" may wait for. */
export const NEXT_KEY_WITHIN = 1500;

/**
 * Follows key presses. Gives back the shortcut a press finishes, or "waiting" when it is the
 * first step of one.
 */
export function createMatcher(keysFor: () => Record<ShortcutId, string>) {
  let pending: { step: string; at: number } | undefined;
  return (step: string, now: number): ShortcutId | 'waiting' | undefined => {
    const all = keysFor();
    const first = pending && now - pending.at <= NEXT_KEY_WITHIN ? pending.step : undefined;
    pending = undefined;
    if (first) {
      const done = SHORTCUT_IDS.find((id) => all[id] === `${first} ${step}`);
      if (done) return done;
    }
    const whole = SHORTCUT_IDS.find((id) => all[id] === step);
    if (whole) return whole;
    if (SHORTCUT_IDS.some((id) => all[id].startsWith(`${step} `))) {
      pending = { step, at: now };
      return 'waiting';
    }
    return undefined;
  };
}
