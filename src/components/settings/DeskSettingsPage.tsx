import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Server } from 'lucide-react';
import { useState } from 'react';
import { deskOptions, snippetList, validPort } from '@/lib/desk';
import { countRepos } from '@/lib/desk-github';
import { allowGitHub, canUse, DESK_APP, signOut } from '@/lib/github-api';
import { allowReminders } from '@/lib/reminders';
import { showToast } from '@/lib/toast';
import { useDesk, useDeskSignedIn } from '@/lib/use-desk';
import { chooseRepos, ConnectDesk } from '../desk/ConnectDesk';
import { GitHubMark } from '../sync/parts';
import { Button, buttonClass, SettingRow } from '../ui/controls';
import { inputClass } from '../ui/Field';
import { SettingsPage } from './SettingsShell';

const CARD = 'bg-surface border-subtle rounded-card p-card gap-xs flex flex-col border';

export function DeskSettingsPage() {
  const options = deskOptions.use();
  const { set } = deskOptions;
  const { items: snippets } = snippetList.use();
  const count = snippets?.length ?? 0;
  return (
    <SettingsPage title="Developer desk" action={<Link to="/desk" className={buttonClass('secondary')}>Open the desk</Link>}>
      <div className="grid items-start gap-5 min-[1200px]:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <GitHubCard />
          <Ports />
        </div>
        <section className={CARD}>
          <h2 className="text-base/[1.35] font-semibold">Tools on the desk</h2>
          <SettingRow title="JWT decoder" detail="Runs on this device" checked={options.jwt} onChange={(jwt) => set({ jwt })} />
          <SettingRow title="Regex tester" detail="JavaScript flavour" checked={options.regex} onChange={(regex) => set({ regex })} />
          <SettingRow title="Snippets" detail={`${count} saved`} checked={options.snippets} onChange={(on) => set({ snippets: on })} />
          <Link to="/settings/desk/snippets" className="text-secondary hover:text-primary -mt-1 pb-1 text-[13px]/[1.4] font-medium underline">Manage snippets</Link>
          <SettingRow title="JSON, Base64, UUID" detail="Quick tools, with colour, hash and diff" checked={options.convert} onChange={(convert) => set({ convert })} />
          <SettingRow title="Timestamp and cron" detail="Quick tools" checked={options.time} onChange={(time) => set({ time })} />
          <SettingRow title="Service status" detail="GitHub, npm, Vercel" checked={options.status} onChange={(status) => set({ status })} />
        </section>
      </div>
    </SettingsPage>
  );
}

function GitHubCard() {
  const client = useQueryClient();
  const options = deskOptions.use();
  const { set } = deskOptions;
  const signedIn = useDeskSignedIn();
  const desk = useDesk();
  const repos = useQuery({ queryKey: ['desk', 'repos'], queryFn: countRepos, enabled: signedIn, staleTime: 60_000, refetchOnWindowFocus: true });
  const [connecting, setConnecting] = useState(false);
  const usable = canUse(DESK_APP);
  const reposText = repos.data === 'all' ? 'All your repositories' : repos.data === undefined ? 'Public repositories, and the ones you choose' : `${repos.data} ${repos.data === 1 ? 'repository' : 'repositories'}, and public ones`;

  return (
    <section aria-label="GitHub" className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base/[1.35] font-semibold"><GitHubMark size={18} />GitHub</h2>
        <span className="text-secondary text-[13px]/[1.4] font-medium">
          {signedIn ? (desk.data ? `Connected as ${desk.data.login}` : 'Connected') : 'Not connected'}
        </span>
      </div>
      {signedIn ? (
        <>
          <SettingRow title="Reviews waiting for you" detail={reposText} checked={options.reviews} onChange={(reviews) => set({ reviews })} />
          <SettingRow title="Your pull requests" detail="With build status" checked={options.mine} onChange={(mine) => set({ mine })} />
          <SettingRow
            title="Desktop alert when a build fails"
            detail="Only on your pull requests"
            checked={options.alerts}
            onChange={async (alerts) => {
              // The notification needs leave from the browser. Without it, the switch stays off.
              if (alerts && !(await allowReminders())) {
                showToast('Your browser said no to notifications, so the alert stays off');
                return;
              }
              set({ alerts });
            }}
          />
          <div className="flex flex-wrap gap-2.5 pt-2">
            <Button onClick={chooseRepos}>Choose repositories</Button>
            <Button
              look="ghost"
              onClick={async () => {
                await signOut(DESK_APP);
                client.removeQueries({ queryKey: ['desk', 'pulls'] });
                await client.invalidateQueries({ queryKey: ['desk'] });
                showToast('GitHub disconnected from the desk. Sync is not affected.');
              }}
            >
              Disconnect
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-secondary text-sm/[1.4]">
            {usable
              ? 'See pull requests that wait for you, and your own with their checks. Helios can read them, and cannot change your code.'
              : 'This copy of Helios was built without a GitHub app for the desk, so it cannot connect. The README says how to add one.'}
          </p>
          <div className="flex gap-2.5 pt-2">
            <Button look="primary" disabled={!usable} onClick={async () => setConnecting(await allowGitHub())}>Connect GitHub</Button>
          </div>
        </>
      )}
      {connecting && <ConnectDesk onClose={() => setConnecting(false)} />}
    </section>
  );
}

function Ports() {
  const { ports } = deskOptions.use();
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState('');

  const save = () => {
    const port = Number(adding?.trim());
    if (!validPort(port)) return setError('A port is a whole number from 1 to 65535.');
    if (ports.includes(port)) return setError(`${port} is in the list already.`);
    deskOptions.set({ ports: [...ports, port].sort((a, b) => a - b) });
    setAdding(null);
    setError('');
  };
  const removePort = (port: number) => {
    const before = ports;
    deskOptions.set({ ports: ports.filter((p) => p !== port) });
    showToast(`Port ${port} removed`, () => deskOptions.set({ ports: before }));
  };

  return (
    <section aria-label="Local servers" className={CARD}>
      <h2 className="flex items-center gap-2 text-base/[1.35] font-semibold"><Server size={18} className="text-secondary" />Local servers</h2>
      <h3 className="text-sm/[1.4] font-medium">Ports to check</h3>
      <div className="flex flex-wrap items-center gap-1.5">
        {ports.map((port) => (
          <button
            key={port}
            type="button"
            title="Remove"
            aria-label={`Remove port ${port}`}
            onClick={() => removePort(port)}
            className="bg-primary border-primary text-canvas rounded-chip cursor-pointer border px-3 py-1.5 text-[13px]/[1.4] font-medium hover:line-through"
          >
            {port}
          </button>
        ))}
        {adding === null ? (
          <button type="button" onClick={() => setAdding('')} className="bg-inset border-inset text-secondary hover:text-primary rounded-chip cursor-pointer border px-3 py-1.5 text-[13px]/[1.4] font-medium">
            Add port
          </button>
        ) : (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <input
              aria-label="Port"
              inputMode="numeric"
              autoFocus
              value={adding}
              placeholder="4200"
              onChange={(e) => {
                setAdding(e.target.value);
                setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setAdding(null);
              }}
              className={`${inputClass(!!error)} !h-[34px] w-24`}
            />
            <Button look="primary" type="submit">Add</Button>
            <Button look="ghost" onClick={() => { setAdding(null); setError(''); }}>Cancel</Button>
          </form>
        )}
      </div>
      {error && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{error}</p>}
      <p className="text-tertiary text-[13px]/[1.4] font-medium">Press a port to remove it. Web servers show their page's title. A browser cannot reach databases, so those show as unknown.</p>
    </section>
  );
}
