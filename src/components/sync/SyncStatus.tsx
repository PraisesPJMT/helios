import { Link } from '@tanstack/react-router';
import { CircleAlert, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { clockStore } from '@/lib/clock';
import { useFolder } from '@/lib/folder';
import { conflictList, gitHubInfo, useSync } from '@/lib/github';
import { agoText } from '@/lib/notes';
import { useNow } from '@/lib/use-now';
import { Dialog } from '../ui/Dialog';
import { IconTile } from './parts';

const LOOK = 'text-secondary hover:text-primary flex cursor-pointer items-center gap-[7px] text-[13px]/[1.4] font-medium whitespace-nowrap max-[1023px]:hidden';

/** Beside the tools on Home: when everything was last the same on GitHub, or what is in the way. */
export function SyncStatus() {
  const { repo, synced, problem, waiting } = gitHubInfo.use();
  const { busy } = useSync();
  const { status } = useFolder();
  const { hour24 } = clockStore.use();
  const now = useNow();
  const { items: conflicts = [] } = conflictList.use();
  const [open, setOpen] = useState(false);
  if (!repo) return null;

  if (problem === 'offline') {
    const changes = waiting === 0 ? 'Everything is' : waiting === 1 ? '1 change is' : `${waiting} changes are`;
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className={LOOK}><CloudOff size={16} />Offline</button>
        {open && (
          <Dialog
            title={navigator.onLine ? 'GitHub does not answer' : 'You are offline'}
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
  return (
    <Link to="/settings/storage" className={LOOK}>
      {problem ? <CircleAlert size={16} className="text-warning" /> : <RefreshCw size={16} />}
      {problem ? 'Sync needs a look' : busy && !synced ? 'Syncing' : `Synced ${agoText(synced, now, hour24)}`}
    </Link>
  );
}
