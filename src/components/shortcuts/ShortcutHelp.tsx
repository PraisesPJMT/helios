import { useNavigate } from '@tanstack/react-router';
import { closeShortcutHelp, usePalette } from '@/lib/palette';
import { isMac } from '@/lib/shortcuts';
import { Dialog } from '../ui/Dialog';
import { ShortcutList } from './ShortcutList';

/** "Show all shortcuts", from anywhere. */
export function ShortcutHelp() {
  const { help } = usePalette();
  const navigate = useNavigate();
  if (!help) return null;
  return (
    <Dialog
      title="Shortcuts"
      detail={isMac() ? undefined : 'Ctrl is the ⌘ key of a Mac.'}
      action="Change shortcuts"
      cancel="Close"
      width={860}
      onSave={() => void navigate({ to: '/settings/shortcuts' })}
      onClose={closeShortcutHelp}
    >
      <ShortcutList />
    </Dialog>
  );
}
