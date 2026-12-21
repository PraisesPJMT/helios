import { CircleCheck, CircleX, FolderClosed, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BRANDS } from '@/lib/brands';
import { drive } from '@/lib/drive';
import { findFolders, type Folder, newFolder, SignInError, signIn, signOut } from '@/lib/drive-api';
import { Button } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Copying } from './Copying';
import { Choice, IconTile } from './parts';

export const DriveMark = ({ size }: { size: number }) => (
  <span aria-hidden className="block shrink-0 [&>svg]:size-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: BRANDS.drive! }} />
);
const mark = <IconTile><DriveMark size={24} /></IconTile>;

type Step = 'ask' | 'waiting' | 'declined' | 'failed' | 'folder' | 'copying';

/** Google's permission, the folder, and the first copy, one after the other. */
export function ConnectDrive({ onClose, onGitHub }: { onClose: () => void; onGitHub: () => void }) {
  const [step, setStep] = useState<Step>('ask');
  const [account, setAccount] = useState('');

  /** Straight from a click, as browsers want for a new window. */
  const open = () => {
    setStep('waiting');
    signIn().then(
      (name) => {
        setAccount(name);
        setStep('folder');
      },
      (error) => setStep(error instanceof SignInError && error.declined ? 'declined' : 'failed'),
    );
  };
  const cancel = () => {
    if (!drive.info.get().place) void signOut();
    onClose();
  };

  if (step === 'ask') {
    const line = (ok: boolean, text: string) => (
      <li className="flex items-center gap-2.5">
        {ok ? <CircleCheck size={18} className="text-success shrink-0" /> : <CircleX size={18} className="text-secondary shrink-0" />}
        {text}
      </li>
    );
    return (
      <Dialog key="ask" title="Connect Google Drive" detail="Google will open in a new window and ask you to approve this:" icon={mark} width={480} action="Continue to Google" onSave={() => { open(); return false; }} onClose={onClose}>
        <ul className="flex flex-col gap-3 text-sm/[1.4] font-medium">
          {line(true, 'Create and update files that Helios makes')}
          {line(false, 'Helios cannot see your other Drive files')}
          {line(false, 'Helios cannot read your mail or contacts')}
        </ul>
      </Dialog>
    );
  }
  if (step === 'waiting') {
    return (
      <Dialog key="waiting" title="Finish in the Google window" detail="Choose your account and select Allow. This page updates by itself." icon={<span className="flex gap-2.5">{mark}<IconTile><RefreshCw size={22} /></IconTile></span>} width={480} action="Open the window again" onSave={() => { open(); return false; }} onClose={cancel}>
        {null}
      </Dialog>
    );
  }
  if (step === 'declined' || step === 'failed') {
    return (
      <Dialog
        key={step}
        title="Google Drive was not connected"
        detail={step === 'declined' ? 'Permission was declined in the Google window. Your work is still saved here.' : 'Google did not answer, or the window closed. Your work is still saved here.'}
        icon={<IconTile><TriangleAlert size={22} /></IconTile>}
        width={480}
        action="Try again"
        cancel={false}
        extra={<Button look="ghost" onClick={onGitHub}>Use GitHub instead</Button>}
        onSave={() => { open(); return false; }}
        onClose={onClose}
      >
        {null}
      </Dialog>
    );
  }
  if (step === 'folder') {
    return (
      <PickFolder
        account={account}
        onPick={(folder) => {
          setStep('copying');
          void drive.connect(account, folder.name, folder.id);
        }}
        onBack={() => setStep('ask')}
        onClose={cancel}
      />
    );
  }
  return (
    <Copying
      sync={drive}
      icon={mark}
      done={(files, place) => `${files} files are in the ${place} folder in your Drive.`}
      link={{ label: 'Open in Drive', url: `https://drive.google.com/drive/folders/${drive.info.get().placeId}` }}
      onClose={onClose}
    />
  );
}

function PickFolder({ account, onPick, onBack, onClose }: { account: string; onPick: (folder: Folder) => void; onBack: () => void; onClose: () => void }) {
  const [found, setFound] = useState<Folder[]>();
  const [chosen, setChosen] = useState('new');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    findFolders().then(
      (folders) => {
        setFound(folders);
        // A folder made on another computer is the one to join.
        if (folders[0]) setChosen(folders[0].id);
      },
      () => setError('Google Drive did not answer. Your work is safe here. Close this and try again.'),
    );
  }, []);
  return (
    <Dialog
      key="folder"
      title="Choose a folder"
      detail={`Signed in as ${account}. You can move the folder later in Drive and Helios will still find it.`}
      icon={mark}
      width={480}
      action="Start syncing"
      cancel="Back"
      busy={!found || busy}
      onSave={async () => {
        setBusy(true);
        const folder = found?.find((f) => f.id === chosen) ?? (await newFolder().catch(() => undefined));
        setBusy(false);
        if (!folder) {
          setError('The folder could not be made. Your work is safe here. Try again.');
          return false;
        }
        onPick(folder);
        return false;
      }}
      onClose={() => (busy ? onClose() : onBack())}
    >
      <div role="radiogroup" aria-label="Folder" className="flex flex-col gap-2.5">
        {found?.map((f) => (
          <Choice key={f.id} name="folder" icon={<FolderClosed size={20} />} title={`My Drive / ${f.name}`} detail="Made by Helios, perhaps on another computer" checked={chosen === f.id} onChoose={() => setChosen(f.id)} />
        ))}
        <Choice name="folder" icon={<FolderClosed size={20} />} title={found?.length ? 'A new Helios folder' : 'My Drive / Helios'} detail={found?.length ? 'Starts again, beside the one above' : 'New folder, recommended'} checked={chosen === 'new'} onChoose={() => setChosen('new')} />
      </div>
      {error && <p role="alert" className="text-danger text-sm/[1.45] font-medium">{error}</p>}
    </Dialog>
  );
}
