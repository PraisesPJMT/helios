import { useEffect, useRef } from 'react';
import { createMatcher, hasModifier, keysOf, SHORTCUT_IDS, type ShortcutId, shortcutStore, stepOf } from '@/lib/shortcuts';
import { shortcutOn, toolsOn } from '@/lib/tools';
import { useActions } from './use-actions';

/** Where typing goes to the page itself, so a single letter is a letter there. */
const TYPING = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [data-own-keys]';

/** Listens for every shortcut, in every tab, on every page. */
export function useShortcuts() {
  const actions = useActions();
  const latest = useRef(actions);
  latest.current = actions;

  useEffect(() => {
    const match = createMatcher(() => {
      const changed = shortcutStore.get();
      return Object.fromEntries(SHORTCUT_IDS.map((id) => [id, keysOf(id, changed)])) as Record<ShortcutId, string>;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat) return;
      const step = stepOf(e);
      if (!step) return;
      const target = e.target instanceof Element ? e.target : null;
      // While typing, in a dialog, or where the page has keys of its own, only keys with ⌘ or Ctrl count.
      const busy = !!target?.closest(TYPING) || !!document.querySelector('dialog[open]');
      if (busy && !hasModifier(step)) return;
      // Space and Enter press the button they are on.
      if ((step === 'Space' || step === 'Enter') && target?.closest('button, a, summary, [role=button], [role=option]')) return;
      const found = match(step, Date.now());
      // A tool that is turned off leaves its keys to the browser.
      if (!found || (found !== 'waiting' && !shortcutOn(found, toolsOn()))) return;
      e.preventDefault();
      if (found !== 'waiting') latest.current[found]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
