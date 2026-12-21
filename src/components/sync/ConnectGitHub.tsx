import { Check, CircleCheck, Copy, FolderClosed, LockKeyhole, Plus, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { connectRepo, gitHubInfo, useSync } from '@/lib/github';
import { askCode, type Code, GitHubError, INSTALL, listRepos, NEW_REPO, readLogin, type Repo, signOut, waitForSignIn } from '@/lib/github-api';
import { useNow } from '@/lib/use-now';
import { Button } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Choice, GitHubMark, IconTile } from './parts';
import { UnlockDialog } from './Passphrase';

const mark = <IconTile><GitHubMark size={24} /></IconTile>;
const openTab = (url: string) => void window.open(url, '_blank', 'noopener');

const explain = (error: unknown) =>
  error instanceof GitHubError && error.reason === 'offline'
    ? 'GitHub did not answer. Your work is safe here. Check your connection and try again.'
    : 'GitHub said no. Your work is safe here. Close this and connect again.';

/** Signing in, picking a repository and the first copy, one after the other. */
export function ConnectGitHub({ onClose }: { onClose: () => void }) {
  const [login, setLogin] = useState<string>();
  const [copying, setCopying] = useState(false);

  if (login === undefined) return <EnterCode onDone={setLogin} onClose={onClose} />;
  if (!copying) {
    return (
      <PickRepo
        login={login}
        onPick={(repo) => {
          setCopying(true);
          void connectRepo(login, repo);
        }}
        onClose={() => {
          // Signed in but nothing picked: forget it, unless a repository was in use already.
          if (!gitHubInfo.get().repo) void signOut();
          onClose();
        }}
      />
    );
  }
  return <Copying onClose={onClose} />;
}

function EnterCode({ onDone, onClose }: { onDone: (login: string) => void; onClose: () => void }) {
  const now = useNow('second').getTime();
  const [code, setCode] = useState<Code>();
  const [problem, setProblem] = useState('');
  const [tries, setTries] = useState(0);

  useEffect(() => {
    const stop = new AbortController();
    setCode(undefined);
    setProblem('');
    void (async () => {
      const asked = await askCode(stop.signal);
      setCode(asked);
      if (await waitForSignIn(asked, stop.signal)) onDone(await readLogin());
      else setProblem('The code was not used. It may have run out, or GitHub was told no. Get a new one to try again.');
    })().catch((error) => {
      if (!stop.signal.aborted) setProblem(explain(error));
    });
    return () => stop.abort();
  }, [tries]);

  const left = code ? Math.max(0, Math.floor((code.expires - now) / 1000)) : 0;
  const copy = () => navigator.clipboard.writeText(code!.code).catch(() => {});
  return (
    <Dialog
      title="Enter this code on GitHub"
      detail="Copy it, then approve Helios at github.com/login/device."
      icon={mark}
      width={480}
      action={problem ? 'Get a new code' : 'Copy code and open GitHub'}
      busy={!code && !problem}
      onSave={async () => {
        if (problem) setTries((n) => n + 1);
        else {
          await copy();
          openTab(code!.url);
        }
        return false;
      }}
      onClose={onClose}
    >
      {!problem && (
        <>
          <div className="bg-inset rounded-control flex min-h-[84px] items-center justify-center gap-3.5 px-4 py-3">
            {code && (
              <>
                <output aria-label="Code" className="font-display text-[44px]/[1.1] font-medium tracking-[-0.02em] select-all">{code.code}</output>
                <button type="button" aria-label="Copy the code" title="Copy the code" onClick={() => void copy()} className="text-secondary hover:text-primary cursor-pointer">
                  <Copy size={20} />
                </button>
              </>
            )}
          </div>
          <p className="text-secondary flex items-center gap-2.5 text-[13px]/[1.4] font-medium tabular-nums">
            <RefreshCw size={16} />
            {code ? `Waiting for GitHub. Code expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}.` : 'Asking GitHub for a code.'}
          </p>
        </>
      )}
      {problem && <p role="alert" className="text-danger text-sm/[1.45] font-medium">{problem}</p>}
    </Dialog>
  );
}

const LOOK_EVERY = 3000;

function PickRepo({ login, onPick, onClose }: { login: string; onPick: (repo: Repo) => void; onClose: () => void }) {
  const [found, setFound] = useState<{ repos: Repo[]; open: number }>();
  const [problem, setProblem] = useState('');
  const [chosen, setChosen] = useState<string>();
  const [make, setMake] = useState(true);
  /** The repository was made, or was there already, and Helios still has to be let in. */
  const [letIn, setLetIn] = useState(false);

  // The person goes to GitHub and comes back, so keep looking.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const look = async () => {
      if (document.visibilityState === 'visible') {
        await listRepos().then(
          (r) => {
            setFound(r);
            setProblem('');
          },
          (error) => setProblem(explain(error)),
        );
      }
      if (!stopped) timer = setTimeout(look, LOOK_EVERY);
    };
    void look();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  const repos = found?.repos ?? [];
  const picked = repos.find((r) => r.name === chosen) ?? repos.find((r) => r.name.endsWith('/helios-data')) ?? repos[0];
  const error = problem && <p role="alert" className="text-danger text-sm/[1.45] font-medium">{problem}</p>;
  const limited = (
    <p className="flex items-center gap-2.5 text-sm/[1.4] font-medium">
      <LockKeyhole size={18} className="text-success shrink-0" />
      Access is limited to the repository you pick.
    </p>
  );

  if (picked) {
    return (
      <Dialog
        key="pick"
        title="Pick a repository"
        detail={`Signed in as ${login}.`}
        icon={mark}
        width={480}
        action="Start syncing"
        extra={<Button look="ghost" onClick={() => openTab(INSTALL)}>Add another</Button>}
        onSave={() => {
          onPick(picked);
          return false;
        }}
        onClose={onClose}
      >
        <div role="radiogroup" aria-label="Repository" className="flex max-h-[280px] flex-col gap-2.5 overflow-y-auto">
          {repos.map((r) => (
            <Choice
              key={r.name}
              name="repo"
              icon={<FolderClosed size={20} />}
              title={r.name}
              detail="Private. Helios writes to a helios folder inside it"
              checked={r.name === picked.name}
              onChoose={() => setChosen(r.name)}
            />
          ))}
        </div>
        {limited}
        {error}
      </Dialog>
    );
  }

  if (letIn) {
    return (
      <Dialog
        key="let-in"
        title="Let Helios use it"
        detail={`On GitHub, choose “Only select repositories”, pick ${make ? 'helios-data' : 'your repository'} and press Install. Then come back here.`}
        icon={mark}
        width={480}
        action="Choose it on GitHub"
        extra={<Button look="ghost" onClick={() => setLetIn(false)}>Back</Button>}
        onSave={() => {
          openTab(INSTALL);
          return false;
        }}
        onClose={onClose}
      >
        <p className="text-secondary flex items-center gap-2.5 text-[13px]/[1.4] font-medium">
          <RefreshCw size={16} className="shrink-0" />
          {found && found.open > 0 ? 'Helios can only see a public repository. Pick a private one, so your notes stay yours.' : 'Waiting for GitHub. This goes on by itself.'}
        </p>
        {error}
      </Dialog>
    );
  }

  return (
    <Dialog
      key="make"
      title="Pick a repository"
      detail={`Signed in as ${login}.`}
      icon={mark}
      width={480}
      action={make ? 'Create it on GitHub' : 'Continue'}
      busy={!found}
      onSave={() => {
        if (make) openTab(NEW_REPO);
        setLetIn(true);
        return false;
      }}
      onClose={onClose}
    >
      <div role="radiogroup" aria-label="Repository" className="flex flex-col gap-2.5">
        <Choice name="repo" icon={<Plus size={20} />} title="Create helios-data" detail="New private repository, recommended" checked={make} onChoose={() => setMake(true)} />
        <Choice name="repo" icon={<FolderClosed size={20} />} title="Use an existing repository" detail="Helios writes to a helios folder inside it" checked={!make} onChoose={() => setMake(false)} />
      </div>
      {limited}
      {error}
    </Dialog>
  );
}

function Copying({ onClose }: { onClose: () => void }) {
  const { busy, done, total } = useSync();
  const { repo, files, problem } = gitHubInfo.use();

  if (busy) {
    return (
      <Dialog key="copying" title="Copying your work" detail={total > 0 ? `${done} of ${total} files. You can keep using Helios.` : 'Looking at the repository. You can keep using Helios.'} icon={<IconTile><RefreshCw size={22} /></IconTile>} width={480} action="Continue in background" cancel={false} onSave={() => {}} onClose={onClose}>
        <progress aria-label="Files copied" max={total || 1} value={done} className="progress w-full" />
      </Dialog>
    );
  }
  if (problem === 'locked') return <UnlockDialog onClose={onClose} />;
  if (problem) {
    return (
      <Dialog key="problem" title="The copy is not finished" detail="Your work is safe here. Helios tries again by itself, and Storage and sync shows how it is going." icon={mark} width={480} action="Close" cancel={false} onSave={() => {}} onClose={onClose}>
        {null}
      </Dialog>
    );
  }
  return (
    <Dialog
      key="done"
      title="Your work is backed up"
      detail={`${files} files are in ${repo}.`}
      icon={<span className="flex gap-2.5">{mark}<IconTile><Check size={22} /></IconTile></span>}
      width={480}
      action="Done"
      cancel={false}
      extra={<Button look="ghost" onClick={() => openTab(`https://github.com/${repo}`)}>View repository</Button>}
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
