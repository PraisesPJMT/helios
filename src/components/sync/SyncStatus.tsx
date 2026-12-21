import { Link } from '@tanstack/react-router';
import { CircleAlert, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { clockStore } from '@/lib/clock';
import { useFolder } from '@/lib/folder';
import { agoText } from '@/lib/notes';
import { services } from '@/lib/services';
import { useNow } from '@/lib/use-now';
import { Dialog } from '../ui/Dialog';
import { IconTile } from './parts';

const LOOK = 'text-secondary hover:text-primary flex cursor-pointer items-center gap-[7px] text-[13px]/[1.4] font-medium whitespace-nowrap max-[1023px]:hidden';

/** Beside the tools on Home: when everything was last the same everywhere, or what is in the way. */
export function SyncStatus() {
  const infos = services.map((s) => s.info.use());
  const busy = services.map((s) => s.use().busy).some(Boolean);
  const conflicts = services.flatMap((s) => s.conflicts.use().items ?? []);
  const { status } = useFolder();
  const { hour24 } = clockStore.use();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const on = infos.filter((i) => i.place);
  if (on.length === 0) return null;

  const offline = on.find((i) => i.problem === 'offline');
  if (offline) {
    const waiting = Math.max(...on.map((i) => i.waiting));
    const changes = waiting === 0 ? 'Everything is' : waiting === 1 ? '1 change is' : `${waiting} changes are`;
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className={LOOK}><CloudOff size={16} />Offline</button>
        {open && (
          <Dialog
            title={navigator.onLine ? 'Sync does not answer' : 'You are offline'}
            detail={`${changes} saved in ${status === 'ready' ? 'your folder' : 'this browser'}${waiting === 0 ? '.' : ' and will sync when you reconnect.'}`}
            icon={<IconTile><Cloud size={22} /></IconTile>}
            width={480}
            action="Got it"
            cancel={false}
            onSave={() => {}}
            onClose={() => setOpen(false)}
          >
            {null}
          </Dialog>
        )}
      </>
    );
  }
  if (conflicts[0]) {
    return (
      <Link to="/notes" search={{ note: conflicts[0].id }} className={LOOK}>
        <CircleAlert size={16} className="text-warning" />{conflicts.length === 1 ? '1 note needs' : `${conflicts.length} notes need`} a choice
      </Link>
    );
  }
  const problem = on.some((i) => i.problem);
  // The one that is furthest behind.
  const synced = Math.min(...on.map((i) => i.synced));
  return (
    <Link to="/settings/storage" className={LOOK}>
      {problem ? <CircleAlert size={16} className="text-warning" /> : <RefreshCw size={16} />}
      {problem ? 'Sync needs a look' : busy && !synced ? 'Syncing' : `Synced ${agoText(synced, now, hour24)}`}
    </Link>
  );
}
