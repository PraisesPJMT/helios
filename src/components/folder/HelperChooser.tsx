import { CircleCheck, Copy, Folder, LoaderCircle, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { folderInfo, adoptHelperFolder } from '@/lib/folder';
import { download, findHelper, type Hello, wholePath } from '@/lib/helper';
import { type Choosing, useChoosing } from '@/lib/helper-chooser';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

const tile = (icon: React.ReactNode) => <span className="bg-inset rounded-tile grid size-12 place-items-center">{icon}</span>;
/** How long to wait between looks for a helper that is being installed. */
const LOOK_EVERY = 2000;

/** Firefox's way to choose a folder: get the helper if it is missing, then name the folder. */
export function HelperChooser() {
  const choosing = useChoosing();
  return choosing ? <Choose choosing={choosing} /> : null;
}

function Choose({ choosing }: { choosing: Choosing }) {
  // Undefined while looking, null when it is not there.
  const [hello, setHello] = useState<Hello | null>();
  const [problem, setProblem] = useState('');
  const [quick, setQuick] = useState(!!choosing.inside);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const found = await findHelper();
      if (stop) return;
      setHello(found ?? null);
      // Installed while the dialog is open, it is found without a press.
      if (!found) timer = setTimeout(() => void look(), LOOK_EVERY);
    };
    void look();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, []);

  // First run's "~/Documents/Helios" needs no questions.
  useEffect(() => {
    if (!hello || !quick) return;
    const path = [hello.documents, choosing.inside].join(hello.separator);
    adoptHelperFolder(path).then(
      () => choosing.done(true),
      (error: Error) => {
        setProblem(`Helios could not use ${path}: ${error.message}. Nothing changed. Check the path, or choose another folder.`);
        setQuick(false);
      },
    );
  }, [hello, quick]);

  if (hello === undefined || (hello && quick)) return null;
  if (hello === null) return <GetHelper onClose={() => choosing.done(false)} />;
  return <NameFolder hello={hello} first={problem} choosing={choosing} />;
}

function GetHelper({ onClose }: { onClose: () => void }) {
  const { url, command } = download();
  const [started, setStarted] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <Dialog
      title="Firefox needs the Helios helper"
      detail="Firefox does not let extensions write to a folder. A small helper app does it for you."
      icon={tile(<Terminal size={24} />)}
      width={480}
      action="Download helper"
      cancel="Keep using browser storage"
      onSave={() => {
        window.open(url, '_blank', 'noopener');
        setStarted(true);
        // Stays open: Helios carries on once the helper answers.
        return false;
      }}
      onClose={onClose}
    >
      <div className="bg-inset rounded-control flex items-center gap-3 px-4 py-3.5">
        <code className="min-w-0 flex-1 font-mono text-[13px]/[1.5] break-words">{command}</code>
        <button
          type="button"
          aria-label={copied ? 'Copied' : 'Copy the command'}
          title={copied ? 'Copied' : 'Copy the command'}
          onClick={() => void navigator.clipboard.writeText(command).then(() => setCopied(true), () => {})}
          className="text-secondary hover:text-primary shrink-0 cursor-pointer"
        >
          {copied ? <CircleCheck size={18} className="text-success" /> : <Copy size={18} />}
        </button>
      </div>
      {started ? (
        <p role="status" className="text-secondary flex items-center gap-3 text-[15px]/[1.45]">
          <LoaderCircle size={18} className="text-accent shrink-0 animate-spin" />
          Run the command in a terminal, in the folder it was saved to. Helios carries on by itself.
        </p>
      ) : (
        <p className="text-secondary flex items-center gap-3 text-[15px]/[1.45]">
          <CircleCheck size={18} className="text-success shrink-0" />
          Until then, notes stay in browser storage
        </p>
      )}
    </Dialog>
  );
}

function NameFolder({ hello, first, choosing }: { hello: Hello; first: string; choosing: Choosing }) {
  const suggested = [hello.documents, 'Helios'].join(hello.separator);
  const [typed, setTyped] = useState(folderInfo.get().name || suggested);
  const [error, setError] = useState(first);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Choose a folder"
      detail="Notes are kept there as Markdown and everything else as JSON. A folder that is not there yet is made."
      icon={tile(<Folder size={24} />)}
      width={520}
      action="Use this folder"
      busy={busy}
      onSave={async () => {
        const path = wholePath(typed, hello);
        if (!path) {
          setError(`Write the whole path, such as ${suggested}.`);
          return false;
        }
        setBusy(true);
        setError('');
        try {
          await adoptHelperFolder(path);
          choosing.done(true);
          return true;
        } catch (e) {
          setError(`Helios could not use that folder: ${(e as Error).message}. Nothing changed. Check the path, or choose another folder.`);
          return false;
        } finally {
          setBusy(false);
        }
      }}
      onClose={() => choosing.done(false)}
    >
      <Field label="Folder" value={typed} onChange={setTyped} error={error || null} help={`Such as ${suggested}`} />
    </Dialog>
  );
}
