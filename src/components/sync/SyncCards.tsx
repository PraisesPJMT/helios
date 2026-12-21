import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { alarmList } from '@/lib/alarms';
import { calendarList, eventList } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { conflictList, disconnectGitHub, gitHubInfo, ON_CONFLICT, type Problem as SyncProblem, syncGitHub, syncOptions, useSync, WHEN } from '@/lib/github';
import { allowGitHub, canUseGitHub } from '@/lib/github-api';
import { aiList, bookmarkList, engineList, quoteList } from '@/lib/lists';
import { agoText, noteList } from '@/lib/notes';
import { open, taskList } from '@/lib/tasks';
import { showToast } from '@/lib/toast';
import { useNow } from '@/lib/use-now';
import { BRANDS } from '@/lib/brands';
import { Button, Card, Chip, SettingRow } from '../ui/controls';
import { ConnectGitHub } from './ConnectGitHub';
import { EncryptDialog, StopEncryptingDialog, UnlockDialog } from './Passphrase';
import { GitHubMark, Problem } from './parts';

const CARD = 'bg-surface border-subtle rounded-card p-card flex flex-col items-start gap-2 border';
const SMALL = 'text-tertiary text-[13px]/[1.4] font-medium';

/** What happened, what is safe, and what to press. */
const PROBLEMS: Record<Exclude<SyncProblem, ''>, string> = {
  offline: 'GitHub did not answer. Your changes are safe here and sync when the connection is back.',
  'sign-in': 'GitHub no longer knows this browser. Your work is safe here. Press Sign in again to go on.',
  gone: 'The repository cannot be reached. It may have been renamed or removed, or Helios may no longer use it. Your work is safe here. Press Sign in again to pick one.',
  locked: 'The files on GitHub are encrypted. Your work is safe here. Enter your passphrase to go on.',
  failed: 'The last sync did not work. Your work is safe here, and Helios tries again by itself. Press Sync now to try at once.',
};

export function SyncCards({ inFolder }: { inFolder: boolean }) {
  const info = gitHubInfo.use();
  const { busy } = useSync();
  const { hour24 } = clockStore.use();
  const now = useNow();
  const { items: conflicts = [] } = conflictList.use();
  const [dialog, setDialog] = useState<'connect' | 'unlock' | 'encrypt' | 'stop'>();
  const [refused, setRefused] = useState(false);
  const connected = info.repo !== '';
  const lost = info.problem === 'sign-in' || info.problem === 'gone';

  const connect = async () => {
    const allowed = await allowGitHub().catch(() => false);
    setRefused(!allowed);
    if (allowed) setDialog('connect');
  };
  const close = () => setDialog(undefined);
  const first = conflicts[0];

  return (
    <>
      <div className="grid grid-cols-1 gap-[18px] min-[1100px]:grid-cols-2">
        <section className={CARD}>
          <Heading icon={<GitHubMark size={18} />} title="GitHub" status={!connected ? 'Not connected' : info.problem ? 'Needs a look' : 'Connected'} />
          {connected ? (
            <>
              <a href={`https://github.com/${info.repo}`} target="_blank" rel="noopener" className="font-mono text-[13px]/[1.55] hover:underline">{info.repo}</a>
              <p className={SMALL}>
                Private, {info.branch} branch. {busy ? 'Syncing now.' : info.committed ? `Last commit ${agoText(info.committed, now, hour24)}.` : info.synced ? `Synced ${agoText(info.synced, now, hour24)}.` : ''}
              </p>
              <div className="mt-auto flex flex-wrap gap-2.5 pt-2">
                {info.problem === 'locked' ? (
                  <Button look="primary" onClick={() => setDialog('unlock')}>Enter passphrase</Button>
                ) : lost ? (
                  <Button look="primary" onClick={() => void connect()}>Sign in again</Button>
                ) : (
                  <Button look="primary" disabled={busy} onClick={() => void syncGitHub()}>Sync now</Button>
                )}
                <Button
                  look="ghost"
                  onClick={() => {
                    void disconnectGitHub();
                    showToast(`${info.repo} is no longer used. Its files are still on GitHub.`);
                  }}
                >
                  Disconnect
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[15px]/[1.45]">Keep full history in a private repository</p>
              <p className={SMALL}>{canUseGitHub() ? 'You choose the one repository Helios can use.' : 'This copy of Helios was built without a GitHub app. The README says how to add one.'}</p>
              <div className="mt-auto pt-2"><Button look="primary" disabled={!canUseGitHub()} onClick={() => void connect()}>Connect GitHub</Button></div>
            </>
          )}
        </section>
        <section className={`${CARD} opacity-60`}>
          <Heading icon={<span className="block size-[18px] [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: BRANDS.drive! }} />} title="Google Drive" status="Not built yet" />
          <p className="text-[15px]/[1.45]">Keep a copy in a Drive folder</p>
          <p className={SMALL}>Helios can only see files it creates.</p>
          <div className="mt-auto pt-2"><Button disabled>Connect Google Drive</Button></div>
        </section>
      </div>
      {refused && <Problem>Helios needs to reach github.com to sign in, and the browser was told no. Nothing changed. Press Connect GitHub to be asked again.</Problem>}
      {connected && info.problem && <Problem>{PROBLEMS[info.problem]}</Problem>}
      {first && (
        <Problem>
          {conflicts.length === 1 ? 'One note' : `${conflicts.length} notes`} changed in two places. Both versions are safe.{' '}
          <Link to="/notes" search={{ note: first.id }} className="text-accent hover:underline">Choose what to keep</Link>
        </Problem>
      )}
      {connected ? (
        <div className="grid grid-cols-1 items-start gap-[18px] min-[1100px]:grid-cols-[3fr_2fr]">
          <WhatSyncs />
          <Card title="How it syncs">
            <Choices label="When" options={WHEN} field="when" />
            <Choices label="If a note changed on both sides" options={ON_CONFLICT} field="both" />
            <SettingRow
              title="Encrypt before upload"
              detail={info.encrypted ? 'With your passphrase' : 'Needs a passphrase'}
              checked={info.encrypted}
              onChange={(on) => setDialog(info.problem === 'locked' ? 'unlock' : on ? 'encrypt' : 'stop')}
            />
          </Card>
        </div>
      ) : (
        <Card title="Sync is off">
          <p className="text-secondary text-[15px]/[1.45]">
            Your work is safe in {inFolder ? 'the folder above' : 'this browser'}. Connect a service to use Helios on another computer or to keep a history.
          </p>
        </Card>
      )}
      {dialog === 'connect' && <ConnectGitHub onClose={close} />}
      {dialog === 'unlock' && <UnlockDialog onClose={close} />}
      {dialog === 'encrypt' && <EncryptDialog onClose={close} />}
      {dialog === 'stop' && <StopEncryptingDialog onClose={close} />}
    </>
  );
}

function Heading({ icon, title, status }: { icon: React.ReactNode; title: string; status: string }) {
  return (
    <div className="flex w-full items-center gap-2">
      <span className="text-accent">{icon}</span>
      <h2 className="flex-1 text-base/[1.35] font-semibold">{title}</h2>
      <span className={SMALL}>{status}</span>
    </div>
  );
}

function Choices<K extends 'when' | 'both'>({ label, options, field }: { label: string; options: Record<ReturnType<typeof syncOptions.get>[K], string>; field: K }) {
  const chosen = syncOptions.use()[field];
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2 pb-1">
      <span className="text-secondary text-sm/[1.4] font-medium">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries<string>(options).map(([key, name]) => (
          <Chip key={key} selected={key === chosen} onClick={() => syncOptions.set({ [field]: key })}>{name}</Chip>
        ))}
      </div>
    </div>
  );
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function WhatSyncs() {
  const options = syncOptions.use();
  const notes = noteList.use().items ?? [];
  const tasks = taskList.use().items ?? [];
  const alarms = alarmList.use().items ?? [];
  const events = eventList.use().items ?? [];
  const calendars = calendarList.use().items ?? [];
  const links = [bookmarkList.use(), engineList.use(), aiList.use(), quoteList.use()].reduce((n, l) => n + (l.items?.length ?? 0), 0);

  const row = (key: 'notes' | 'tasks' | 'calendar' | 'alarms' | 'links' | 'look', title: string, detail: string) => (
    <SettingRow
      title={title}
      detail={detail}
      checked={options[key]}
      onChange={(on) => {
        syncOptions.set({ [key]: on });
        // Turning one on is a change to catch up with.
        if (on && options.when === 'change') void syncGitHub();
      }}
    />
  );
  return (
    <Card title="What syncs">
      <div className="grid grid-cols-1 gap-x-5 min-[1000px]:grid-cols-2">
        {row('notes', 'Notes', count(notes.length, 'file'))}
        {row('alarms', 'Alarms and focus', count(alarms.length, 'alarm'))}
        {row('calendar', 'Calendar', `${count(events.length, 'event')}, ${count(calendars.length, 'calendar')}`)}
        {row('links', 'Bookmarks, links and quotes', count(links, 'item'))}
        {row('tasks', 'Tasks', `${open(tasks).length} open`)}
        {row('look', 'Look and layout', options.look ? 'The same everywhere' : 'Per computer')}
      </div>
    </Card>
  );
}
