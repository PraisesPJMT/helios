import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { clockStore } from '@/lib/clock';
import type { Sync } from '@/lib/sync';
import { type Note, toFile, whenText } from '@/lib/notes';
import { type Conflict, difference } from '@/lib/remote-notes';
import { showToast } from '@/lib/toast';
import { useNow } from '@/lib/use-now';
import { Button } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { IconTile } from './parts';

/** Shows both versions of a note, on the note itself. Closing it leaves both as they are. */
export function ConflictDialog({ sync, note, conflict, onClose }: { sync: Sync; note: Note; conflict: Conflict; onClose: () => void }) {
  const now = useNow();
  const { hour24 } = clockStore.use();
  const [keep, setKeep] = useState<'mine' | 'theirs'>('mine');
  const [mine, theirs] = difference(toFile(note), conflict.text);
  const settle = (what: 'mine' | 'theirs' | 'both') =>
    sync.settle(conflict, what).catch(() => showToast('That did not work. Both versions are still safe. Try again.'));

  return (
    <Dialog
      title="This note changed in two places"
      detail={note.file}
      icon={<IconTile><TriangleAlert size={22} /></IconTile>}
      width={480}
      action={keep === 'mine' ? 'Keep this computer’s' : `Keep ${sync.name}’s`}
      cancel="Decide later"
      extra={<Button look="ghost" onClick={() => void settle('both').then(onClose)}>Keep both</Button>}
      onSave={() => settle(keep)}
      onClose={onClose}
    >
      <div role="radiogroup" aria-label="Version to keep" className="grid grid-cols-2 gap-3">
        <Version title="This computer" when={whenText(note.edited, now, hour24)} line={mine} checked={keep === 'mine'} onChoose={() => setKeep('mine')} />
        <Version title={sync.name} when={whenText(conflict.edited, now, hour24)} line={theirs} checked={keep === 'theirs'} onChoose={() => setKeep('theirs')} />
      </div>
    </Dialog>
  );
}

function Version({ title, when, line, checked, onChoose }: { title: string; when: string; line: string; checked: boolean; onChoose: () => void }) {
  return (
    <label className={`rounded-control has-focus-visible:outline-accent flex min-w-0 cursor-pointer flex-col gap-1.5 border p-3.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${checked ? 'bg-accent-soft border-accent' : 'bg-surface border-strong'}`}>
      <input type="radio" name="version" checked={checked} onChange={onChoose} className="sr-only" />
      <span className="text-sm/[1.4] font-medium">{title}</span>
      <span className="text-secondary text-[13px]/[1.4] font-medium">{when}</span>
      <span className="line-clamp-4 font-mono text-xs/[1.5] break-words">{line}</span>
    </label>
  );
}
