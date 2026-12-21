import { FolderClosed } from 'lucide-react';
import { useState } from 'react';
import { allowFolder, chooseFolder, folderInfo, useFolder } from '@/lib/folder';
import { Button } from './ui/controls';
import { Dialog } from './ui/Dialog';

/** Closing it is an answer too, so it does not come back in every new tab. */
const ASK_AGAIN = 12 * 60 * 60_000;

/** Chrome may take the folder away when it restarts. This asks for it back, on Home. */
export function FolderAccess() {
  const { status } = useFolder();
  const { name, files, askedAt } = folderInfo.use();
  const [error, setError] = useState('');
  if (status !== 'ask' || Date.now() - askedAt < ASK_AGAIN) return null;

  const run = async (work: () => Promise<boolean>) => {
    const done = await work().catch(() => false);
    if (!done) setError('The folder is still closed to Helios. Your notes are safe in this browser. Press Allow access to be asked again.');
    return done;
  };
  return (
    <Dialog
      title="Let Helios use your folder again"
      detail="The browser asks for this after a restart. Nothing was lost."
      action="Allow access"
      cancel="Not now"
      width={480}
      icon={<span className="bg-inset rounded-tile grid size-12 place-items-center"><FolderClosed size={24} /></span>}
      extra={<Button look="ghost" onClick={() => void run(chooseFolder)}>Choose another</Button>}
      onSave={() => run(allowFolder)}
      onClose={() => folderInfo.set({ askedAt: Date.now() })}
    >
      <div className="bg-surface border-strong rounded-control flex items-center gap-3.5 border px-4 py-3.5 font-medium">
        <FolderClosed size={22} className="text-secondary shrink-0" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm/[1.4]">{name}</span>
          <span className="text-secondary text-[13px]/[1.4]">{files} {files === 1 ? 'file' : 'files'}</span>
        </span>
      </div>
      {error && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{error}</p>}
    </Dialog>
  );
}
