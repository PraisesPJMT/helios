import { useNavigate } from '@tanstack/react-router';
import { nextQuote, switchDayNight, toggleFocus, toggleHidden } from '@/lib/commands';
import { add } from '@/lib/list';
import { newNote, noteList } from '@/lib/notes';
import { openShortcutHelp, togglePalette } from '@/lib/palette';
import type { ShortcutId } from '@/lib/shortcuts';

/** What each shortcut does. The palette offers the same. */
export function useActions(): Record<ShortcutId, () => void> {
  const navigate = useNavigate();
  const onHome = () => location.hash.replace(/^#/, '').split('?')[0] === '/';
  return {
    palette: togglePalette,
    home: () => void navigate({ to: '/' }),
    calendar: () => void navigate({ to: '/calendar' }),
    notes: () => void navigate({ to: '/notes' }),
    ideas: () => void navigate({ to: '/ideas' }),
    tasks: () => void navigate({ to: '/tasks' }),
    timer: () => void navigate({ to: '/timer' }),
    desk: () => void navigate({ to: '/desk' }),
    settings: () => void navigate({ to: '/settings/appearance' }),
    newNote: () => {
      const note = newNote();
      noteList.update((all) => add(all, note));
      void navigate({ to: '/notes', search: { note: note.id } });
    },
    newTask: () => void navigate({ to: '/tasks', search: { task: 'new' } }),
    focus: toggleFocus,
    // Only Home shows a quote.
    quote: () => (onHome() ? nextQuote() : void navigate({ to: '/' })),
    dayNight: () => switchDayNight(),
    hide: () => {
      if (!onHome()) void navigate({ to: '/' });
      toggleHidden();
    },
    help: openShortcutHelp,
  };
}
