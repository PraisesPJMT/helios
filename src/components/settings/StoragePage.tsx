import { FolderClosed, Globe } from 'lucide-react';
import { useState } from 'react';
import { dayKey } from '@/lib/calendar';
import { allowFolder, canUseFolder, chooseFolder, everything, folderInfo, helperFolder, leaveFolder, syncFolder, useFolder } from '@/lib/folder';
import { showToast } from '@/lib/toast';
import { zip } from '@/lib/zip';
import { Problem } from '../sync/parts';
import { SyncCards } from '../sync/SyncCards';
import { Button } from '../ui/controls';
import { SettingsPage } from './SettingsShell';

const sizeText = (bytes: number) => (bytes < 100_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

async function exportAll() {
  const now = new Date();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(zip(await everything(), now));
  link.download = `helios-${dayKey(now)}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function StoragePage() {
  const { status, busy } = useFolder();
  const { name, files, bytes } = folderInfo.use();
  const [error, setError] = useState('');
  const possible = canUseFolder();
  const chosen = status !== undefined && status !== 'none';
  // Through the helper, Helios knows where the folder is and can open it.
  const native = chosen ? helperFolder() : undefined;

  const run = (work: () => Promise<unknown>) => async () => {
    setError('');
    await work().catch(() => setError('That did not work. Everything is still safe in this browser. Try again, or choose another folder.'));
  };

  return (
    <SettingsPage title="Storage and sync" action={<Button onClick={run(exportAll)}>Export everything</Button>}>
      <section className="bg-surface border-subtle rounded-card p-card flex flex-wrap items-center gap-4 border">
        <div className="flex min-w-[280px] flex-1 flex-col gap-1.5">
          <h2 className="flex items-center gap-2 text-base/[1.35] font-semibold">
            {chosen ? <FolderClosed size={18} className="text-secondary" /> : <Globe size={18} className="text-secondary" />}
            {chosen || possible ? 'On this computer' : 'In this browser'}
          </h2>
          {chosen ? (
            <>
              <p className="font-mono text-[13px]/[1.55]">{name}</p>
              <p className="text-tertiary text-[13px]/[1.4] font-medium">
                {files} {files === 1 ? 'file' : 'files'}, {sizeText(bytes)}. Notes are Markdown, everything else is JSON.
              </p>
            </>
          ) : possible ? (
            <p className="text-secondary text-[15px]/[1.45]">
              Everything is in this browser only, and clearing browser data removes it. Choose a folder, such as a new one called Helios in Documents, to keep plain files too.
            </p>
          ) : (
            <p className="text-secondary text-[15px]/[1.45]">
              Firefox does not let extensions write to a folder, so your work stays in this browser. Clearing browser data removes it. Export everything now and then to keep a copy.
            </p>
          )}
        </div>
        <div className="flex gap-2.5">
          {status === 'ask' && <Button look="primary" onClick={run(allowFolder)}>Allow access</Button>}
          {status === 'failed' && <Button look="primary" disabled={busy} onClick={run(syncFolder)}>Try again</Button>}
          {possible && <Button look={chosen ? 'secondary' : 'primary'} onClick={run(chooseFolder)}>{chosen ? 'Change folder' : 'Choose a folder'}</Button>}
          {native && status === 'ready' && <Button onClick={run(() => native.open())}>Open</Button>}
          {chosen && (
            <Button
              look="ghost"
              onClick={run(async () => {
                await leaveFolder();
                showToast(`${name} is no longer used. Its files are still there.`);
              })}
            >
              Stop using it
            </Button>
          )}
        </div>
      </section>
      {status === 'ask' && <Problem>The browser asks for the folder again after a restart. Nothing was lost. Press Allow access and Helios catches up.</Problem>}
      {status === 'failed' && (
        <Problem>
          {native
            ? 'The Helios helper or the folder did not answer. The helper may have been removed, or the folder moved. Your work is safe in this browser. Press Try again, or Change folder to install the helper again.'
            : 'The folder did not answer. It may have been moved or be on a drive that is not connected. Your work is safe in this browser.'}
        </Problem>
      )}
      {error && <Problem>{error}</Problem>}
      {chosen && (
        <p className="text-tertiary text-[15px]/[1.45]">
          You can edit the notes in any app and Helios follows. Lists and settings are JSON files: a change made to them in the folder, or by another browser that uses it, is joined with what is here.
        </p>
      )}
      <SyncCards inFolder={status === 'ready'} />
    </SettingsPage>
  );
}
