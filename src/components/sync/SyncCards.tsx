import { Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { alarmList } from '@/lib/alarms';
import { calendarList, eventList } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { drive } from '@/lib/drive';
import { allowDrive, canUseDrive, redirectUrl } from '@/lib/drive-api';
import { github } from '@/lib/github';
import { allowGitHub, canUseGitHub } from '@/lib/github-api';
import { snippetList } from '@/lib/desk';
import { boardsOf, ideaList } from '@/lib/ideas';
import { aiList, bookmarkList, engineList, quoteList } from '@/lib/lists';
import { agoText, noteList } from '@/lib/notes';
import { services } from '@/lib/services';
import { ON_CONFLICT, type Problem as SyncProblem, type Sync, syncOptions, WHEN } from '@/lib/sync';
import { open, taskList } from '@/lib/tasks';
import { showToast } from '@/lib/toast';
import { useNow } from '@/lib/use-now';
import { Button, Card, Chip, SettingRow } from '../ui/controls';
import { ConnectDrive, DriveMark } from './ConnectDrive';
import { ConnectGitHub } from './ConnectGitHub';
import { EncryptDialog, StopEncryptingDialog, UnlockDialog } from './Passphrase';
import { GitHubMark, Problem } from './parts';

const CARD = 'bg-surface border-subtle rounded-card p-card flex flex-col items-start gap-2 border';
const SMALL = 'text-tertiary text-[13px]/[1.4] font-medium';

/** What happened, what is safe, and what to press. */
const problemText = (problem: Exclude<SyncProblem, ''>, name: string, place: string) => ({
  offline: `${name} did not answer. Your changes are safe here and sync when the connection is back.`,
  'sign-in': `${name} no longer knows this browser. Your work is safe here. Press Sign in again to go on.`,
  gone: `${place} cannot be reached. It may have been renamed or removed, or Helios may no longer use it. Your work is safe here. Press Sign in again to pick one.`,
  locked: `The files in ${name} are encrypted. Your work is safe here. Enter your passphrase to go on.`,
  failed: `The last sync with ${name} did not work. Your work is safe here, and Helios tries again by itself. Press Sync now to try at once.`,
})[problem];

type Open = 'github' | 'drive' | 'encrypt' | 'stop' | { unlock: Sync };

export function SyncCards({ inFolder }: { inFolder: boolean }) {
  const [dialog, setDialog] = useState<Open>();
  const [refused, setRefused] = useState(false);
  const git = github.info.use();
  const cloud = drive.info.use();
  const connected = services.filter((s) => s.info.get().place);
  const encrypted = connected.length > 0 && connected.every((s) => s.info.get().encrypted);
  const close = () => setDialog(undefined);

  const connectGitHub = async () => {
    const allowed = await allowGitHub().catch(() => false);
    setRefused(!allowed);
    if (allowed) setDialog('github');
  };
  const connectDrive = async () => {
    const allowed = await allowDrive().catch(() => false);
    setRefused(!allowed);
    if (allowed) setDialog('drive');
  };
  const locked = connected.find((s) => s.info.get().problem === 'locked');

  return (
    <>
      <div className="grid grid-cols-1 gap-[18px] min-[1100px]:grid-cols-2">
        <ServiceCard
          sync={github}
          icon={<GitHubMark size={18} />}
          pitch="Keep full history in a private repository"
          detail={canUseGitHub() ? 'You choose the one repository Helios can use.' : 'This copy of Helios was built without a GitHub app. The README says how to add one.'}
          place={<a href={`https://github.com/${git.place}`} target="_blank" rel="noopener" className="font-mono text-[13px]/[1.55] hover:underline">{git.place}</a>}
          where={`Private, ${git.placeId} branch.`}
          ready={canUseGitHub()}
          onConnect={() => void connectGitHub()}
          onUnlock={() => setDialog({ unlock: github })}
        />
        <ServiceCard
          sync={drive}
          icon={<DriveMark size={18} />}
          pitch="Keep a copy in a Drive folder"
          detail={canUseDrive() ? 'Helios can only see files it creates.' : `This copy of Helios was built without a Google client. The README says how to add one${redirectUrl() ? `, with this address: ${redirectUrl()}` : ''}.`}
          place={<a href={`https://drive.google.com/drive/folders/${cloud.placeId}`} target="_blank" rel="noopener" className="font-mono text-[13px]/[1.55] hover:underline">My Drive / {cloud.place}</a>}
          where={`Signed in as ${cloud.account}.`}
          ready={canUseDrive()}
          onConnect={() => void connectDrive()}
          onUnlock={() => setDialog({ unlock: drive })}
        />
      </div>
      {refused && <Problem>The browser was told no when it asked if Helios may send your work there. Nothing changed. Press Connect again to be asked again.</Problem>}
      {connected.length > 0 ? (
        <div className="grid grid-cols-1 items-start gap-[18px] min-[1100px]:grid-cols-[3fr_2fr]">
          <WhatSyncs />
          <Card title="How it syncs">
            <Choices label="When" options={WHEN} field="when" />
            <Choices label="If a note changed on both sides" options={ON_CONFLICT} field="both" />
            <SettingRow
              title="Encrypt before upload"
              detail={encrypted ? 'With your passphrase' : 'Needs a passphrase'}
              checked={encrypted}
              onChange={(on) => setDialog(locked ? { unlock: locked } : on ? 'encrypt' : 'stop')}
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
      {dialog === 'github' && <ConnectGitHub onClose={close} />}
      {dialog === 'drive' && <ConnectDrive onClose={close} onGitHub={() => void connectGitHub()} />}
      {dialog === 'encrypt' && <EncryptDialog onClose={close} />}
      {dialog === 'stop' && <StopEncryptingDialog onClose={close} />}
      {typeof dialog === 'object' && <UnlockDialog sync={dialog.unlock} onClose={close} />}
    </>
  );
}

interface CardProps {
  sync: Sync;
  icon: ReactNode;
  pitch: string;
  detail: string;
  place: ReactNode;
  where: string;
  ready: boolean;
  onConnect: () => void;
  onUnlock: () => void;
}

function ServiceCard({ sync, icon, pitch, detail, place, where, ready, onConnect, onUnlock }: CardProps) {
  const info = sync.info.use();
  const { busy } = sync.use();
  const { hour24 } = clockStore.use();
  const now = useNow();
  const { items: conflicts = [] } = sync.conflicts.use();
  const connected = info.place !== '';
  const lost = info.problem === 'sign-in' || info.problem === 'gone';
  const first = conflicts[0];

  return (
    <section aria-label={sync.name} className={CARD}>
      <div className="flex w-full items-center gap-2">
        <span className="text-secondary">{icon}</span>
        <h2 className="flex-1 text-base/[1.35] font-semibold">{sync.name}</h2>
        <span className={SMALL}>{!connected ? 'Not connected' : info.problem ? 'Needs a look' : 'Connected'}</span>
      </div>
      {connected ? (
        <>
          {place}
          <p className={SMALL}>
            {where} {busy ? 'Syncing now.' : info.committed ? `Last saved there ${agoText(info.committed, now, hour24)}.` : info.synced ? `Synced ${agoText(info.synced, now, hour24)}.` : ''}
          </p>
          {info.problem && <p role="alert" className="text-secondary text-[13px]/[1.45] font-medium">{problemText(info.problem, sync.name, info.place)}</p>}
          {first && (
            <p role="alert" className="text-secondary text-[13px]/[1.45] font-medium">
              {conflicts.length === 1 ? 'One note' : `${conflicts.length} notes`} changed in two places. Both versions are safe.{' '}
              <Link to="/notes" search={{ note: first.id }} className="text-accent hover:underline">Choose what to keep</Link>
            </p>
          )}
          <div className="mt-auto flex flex-wrap gap-2.5 pt-2">
            {info.problem === 'locked' ? (
              <Button look="primary" onClick={onUnlock}>Enter passphrase</Button>
            ) : lost ? (
              <Button look="primary" onClick={onConnect}>Sign in again</Button>
            ) : (
              <Button look="primary" disabled={busy} onClick={() => void sync.sync()}>Sync now</Button>
            )}
            <Button
              look="ghost"
              onClick={() => {
                void sync.disconnect();
                showToast(`${sync.name} is no longer used. Its files are still there.`);
              }}
            >
              Disconnect
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[15px]/[1.45]">{pitch}</p>
          <p className={`${SMALL} break-all`}>{detail}</p>
          <div className="mt-auto pt-2"><Button look="primary" disabled={!ready} onClick={onConnect}>Connect {sync.name}</Button></div>
        </>
      )}
    </section>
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
  const ideas = ideaList.use().items ?? [];
  const snippets = snippetList.use().items ?? [];
  const alarms = alarmList.use().items ?? [];
  const events = eventList.use().items ?? [];
  const calendars = calendarList.use().items ?? [];
  const links = [bookmarkList.use(), engineList.use(), aiList.use(), quoteList.use()].reduce((n, l) => n + (l.items?.length ?? 0), 0);

  const row = (key: 'notes' | 'tasks' | 'calendar' | 'alarms' | 'links' | 'ideas' | 'snippets' | 'look', title: string, detail: string) => (
    <SettingRow
      title={title}
      detail={detail}
      checked={options[key]}
      onChange={(on) => {
        syncOptions.set({ [key]: on });
        // Turning one on is a change to catch up with.
        if (on && options.when === 'change') services.forEach((s) => void s.sync());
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
        {row('ideas', 'Ideas', count(boardsOf(ideas).length, 'board'))}
        {row('snippets', 'Snippets', count(snippets.length, 'snippet'))}
        {row('look', 'Look and layout', options.look ? 'The same everywhere' : 'Per computer')}
      </div>
    </Card>
  );
}
