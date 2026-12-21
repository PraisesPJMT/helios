import { Check, CircleCheck, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Sync } from '@/lib/sync';
import { Button } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { IconTile } from './parts';
import { UnlockDialog } from './Passphrase';

interface Props {
  sync: Sync;
  icon: ReactNode;
  done: (files: number, place: string) => string;
  link: { label: string; url: string };
  onClose: () => void;
}

/** The first sync with a service, then how it went. */
export function Copying({ sync, icon, done, link, onClose }: Props) {
  const { busy, done: copied, total } = sync.use();
  const { place, files, problem } = sync.info.use();

  if (busy) {
    return (
      <Dialog key="copying" title="Copying your work" detail={total > 0 ? `${copied} of ${total} files. You can keep using Helios.` : `Looking at ${sync.name}. You can keep using Helios.`} icon={<IconTile><RefreshCw size={22} /></IconTile>} width={480} action="Continue in background" cancel={false} onSave={() => {}} onClose={onClose}>
        <progress aria-label="Files copied" max={total || 1} value={copied} className="progress w-full" />
      </Dialog>
    );
  }
  if (problem === 'locked') return <UnlockDialog sync={sync} onClose={onClose} />;
  if (problem) {
    return (
      <Dialog key="problem" title="The copy is not finished" detail="Your work is safe here. Helios tries again by itself, and Storage and sync shows how it is going." icon={icon} width={480} action="Close" cancel={false} onSave={() => {}} onClose={onClose}>
        {null}
      </Dialog>
    );
  }
  return (
    <Dialog
      key="done"
      title={`Your work is in ${sync.name}`}
      detail={done(files, place)}
      icon={<span className="flex gap-2.5">{icon}<IconTile><Check size={22} /></IconTile></span>}
      width={480}
      action="Done"
      cancel={false}
      extra={<Button look="ghost" onClick={() => void window.open(link.url, '_blank', 'noopener')}>{link.label}</Button>}
      onSave={() => {}}
      onClose={onClose}
    >
      <ul className="flex flex-col gap-3 text-sm/[1.4] font-medium">
        {['Notes, tasks, events, alarms and bookmarks', 'New changes sync a few seconds after you stop typing'].map((text) => (
          <li key={text} className="flex items-center gap-2.5"><CircleCheck size={18} className="text-success shrink-0" />{text}</li>
        ))}
      </ul>
    </Dialog>
  );
}
