import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Braces, CircleCheck, CircleX, Cloud, Code, GitPullRequest, KeyRound, RefreshCw, Server } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { checkPort, deskOptions, fetchStatus, type Health, mayReachLocalhost, allowLocalhost, type PortCheck, SERVICES, snippetList } from '@/lib/desk';
import { type Checks, type Pull } from '@/lib/desk-github';
import { decodeJwt, relativeTime, testRegex } from '@/lib/devtools';
import { allowGitHub, canUse, DESK_APP } from '@/lib/github-api';
import { showToast } from '@/lib/toast';
import { deskProblem, useDesk, useDeskSignedIn } from '@/lib/use-desk';
import { useNow } from '@/lib/use-now';
import { AppRail } from '../AppRail';
import { GitHubMark } from '../sync/parts';
import { Button, buttonClass, Chip } from '../ui/controls';
import { ConnectDesk } from './ConnectDesk';
import { type Tool, ToolDialog, TOOLS } from './ToolDialog';

const CARD = 'bg-surface border-subtle rounded-card p-card gap-xs flex flex-col border';
const BOX = 'bg-inset rounded-control w-full px-3.5 py-3 font-mono text-[13px]/[1.6] outline-none focus:inset-ring focus:inset-ring-accent';
const MUTED = 'text-tertiary text-[13px]/[1.4] font-medium';

function Card({ title, icon, aside, children }: { title: string; icon?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base/[1.35] font-semibold">{icon}{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function DeskPage() {
  const options = deskOptions.use();
  const signedIn = useDeskSignedIn();
  const [connecting, setConnecting] = useState(false);
  const asked = useSearch({ from: '/desk' }).tool;
  const navigate = useNavigate();
  const [chosen, setTool] = useState<Tool | null>(null);
  // From the palette, as in "JSON tool".
  const tool = chosen ?? (TOOLS as readonly string[]).find((t) => t === asked) as Tool | undefined ?? null;
  const offer = canUse(DESK_APP) && !signedIn && options.offerGitHub;
  const pulls = signedIn && (options.reviews || options.mine);

  return (
    <div className="flex h-dvh">
      <AppRail />
      <main className="min-w-0 flex-1 overflow-y-auto px-10 py-8">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-[18px]">
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-[44px]/[1.1] font-medium tracking-[-0.02em]">Developer desk</h1>
            <Link to="/settings/desk" className={buttonClass('secondary')}>Choose tools</Link>
          </div>
          {offer && <ConnectHero onConnect={async () => setConnecting(await allowGitHub())} />}
          <div className="grid items-start gap-[18px] min-[900px]:grid-cols-2 min-[1200px]:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-[18px]">
              {pulls && <PullCards />}
              <LocalServers ports={options.ports} />
            </div>
            <div className="flex min-w-0 flex-col gap-[18px]">
              {options.jwt && <JwtDecoder />}
              {options.regex && <RegexTester />}
              {(options.convert || options.time) && <QuickTools onOpen={setTool} />}
            </div>
            <div className="flex min-w-0 flex-col gap-[18px]">
              {options.snippets && <Snippets />}
              {options.status && <ServiceStatus />}
            </div>
          </div>
        </div>
      </main>
      {connecting && <ConnectDesk onClose={() => setConnecting(false)} />}
      {tool && <ToolDialog tool={tool} onClose={() => {
        setTool(null);
        if (asked) void navigate({ to: '/desk', search: {}, replace: true });
      }} />}
    </div>
  );
}

function ConnectHero({ onConnect }: { onConnect: () => Promise<void> }) {
  return (
    <section aria-label="GitHub" className="flex flex-col items-center gap-3.5 py-14 text-center">
      <GitHubMark size={40} />
      <h2 className="font-display text-[28px]/[1.2] font-medium tracking-[-0.01em]">See reviews and builds here</h2>
      <p className="text-secondary text-[15px]/[1.45]">Helios reads your pull requests and checks. It cannot change your code.</p>
      <div className="flex gap-2.5 pt-2">
        <Button look="primary" onClick={() => void onConnect()}>Connect GitHub</Button>
        <Button look="ghost" onClick={() => deskOptions.set({ offerGitHub: false })}>Not now</Button>
      </div>
    </section>
  );
}

// ---- GitHub

const CHECKS: Record<Checks, { icon: ReactNode; words: (p: Pull) => string }> = {
  failing: { icon: <CircleX size={18} className="text-danger" />, words: (p) => `${p.failing} failing` },
  running: { icon: <RefreshCw size={18} className="text-warning" />, words: () => 'running' },
  passing: { icon: <CircleCheck size={18} className="text-success" />, words: () => 'passing' },
  none: { icon: <GitPullRequest size={18} className="text-tertiary" />, words: () => 'no checks' },
};

export function PullRow({ pull }: { pull: Pull }) {
  const { icon, words } = CHECKS[pull.checks];
  return (
    <li>
      <a href={pull.url} target="_blank" rel="noreferrer" className="py-row group flex items-center gap-2.5">
        <span className="shrink-0" title={pull.checks}>{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="truncate text-sm/[1.4] font-medium group-hover:underline">{pull.title}</span>
          <span className="text-tertiary font-mono text-xs/[1.5] whitespace-pre">{`${pull.repo} #${pull.number}  ${pull.draft ? 'draft, ' : ''}${words(pull)}`}</span>
        </span>
      </a>
    </li>
  );
}

function PullCards() {
  const { reviews, mine } = deskOptions.use();
  const desk = useDesk();
  const body = (list: Pull[] | undefined, empty: string) =>
    desk.error && !desk.data ? (
      <div className="flex flex-col items-start gap-2.5 py-1">
        <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{deskProblem(desk.error)}</p>
        <Button onClick={() => void desk.refetch()}>Try again</Button>
      </div>
    ) : !list ? (
      <p className={`${MUTED} py-row`}>Asking GitHub…</p>
    ) : list.length === 0 ? (
      <p className={`${MUTED} py-row`}>{empty}</p>
    ) : (
      <ul>{list.map((p) => <PullRow key={p.url} pull={p} />)}</ul>
    );
  return (
    <>
      {reviews && (
        <Card title="Waiting for your review" icon={<GitPullRequest size={18} className="text-secondary" />}>
          {body(desk.data?.reviews, 'Nothing waits for you.')}
        </Card>
      )}
      {mine && <Card title="Your pull requests">{body(desk.data?.mine, 'You have no open pull requests.')}</Card>}
    </>
  );
}

// ---- Local servers

const DOT: Record<PortCheck['state'], string> = { running: 'bg-success', stopped: 'bg-strong', unknown: 'bg-strong' };

export function LocalServers({ ports }: { ports: number[] }) {
  const client = useQueryClient();
  const allowed = useQuery({ queryKey: ['desk', 'localhost'], queryFn: mayReachLocalhost, staleTime: Infinity });
  const checks = useQuery({
    queryKey: ['desk', 'ports', ports],
    queryFn: () => Promise.all(ports.map(checkPort)),
    enabled: allowed.data === true,
    refetchInterval: 10_000,
  });
  return (
    <Card title="Local servers" icon={<Server size={18} className="text-secondary" />}>
      {allowed.data === false ? (
        <div className="flex flex-col items-start gap-2.5 py-1">
          <p className="text-secondary text-sm/[1.4]">Finds what is running on {ports.length > 0 ? ports.join(', ') : 'the ports you pick'}. Your browser asks first, as Helios has to reach this computer.</p>
          <Button
            onClick={async () => {
              if (await allowLocalhost()) await client.invalidateQueries({ queryKey: ['desk', 'localhost'] });
            }}
          >
            Check ports
          </Button>
        </div>
      ) : ports.length === 0 ? (
        <p className={`${MUTED} py-row`}>No ports to check. Add some in Settings.</p>
      ) : (
        <ul>
          {(checks.data ?? ports.map((port): PortCheck | undefined => ({ port, state: 'stopped', name: '' }))).map((c) => c && (
            <li key={c.port} className="py-row flex items-center gap-2.5">
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${checks.data ? DOT[c.state] : 'bg-inset'}`} />
              {c.state === 'running' ? (
                <a href={`http://localhost:${c.port}/`} target="_blank" rel="noreferrer" className="flex-1 font-mono text-sm/[1.4] hover:underline">localhost:{c.port}</a>
              ) : (
                <span className="flex-1 font-mono text-sm/[1.4]">localhost:{c.port}</span>
              )}
              <span className={`${MUTED} truncate`}>
                {!checks.data ? '' : c.state === 'running' ? c.name : c.state === 'unknown' ? `${c.name}, not a web server` : c.name ? `${c.name}, stopped` : 'stopped'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {allowed.data && ports.some((p) => checks.data?.find((c) => c.port === p)?.state === 'unknown') && (
        <p className={MUTED}>A browser can only reach web servers, so databases show as unknown.</p>
      )}
    </Card>
  );
}

// ---- JWT

function JwtDecoder() {
  const now = useNow();
  const [token, setToken] = useState('');
  const read = token.trim() ? decodeJwt(token) : undefined;
  return (
    <Card title="JWT decoder" icon={<KeyRound size={18} className="text-secondary" />}>
      <textarea
        aria-label="Token"
        rows={2}
        spellCheck={false}
        value={token}
        placeholder="Paste a token"
        onChange={(e) => setToken(e.target.value)}
        className={`${BOX} text-secondary resize-none break-all`}
      />
      {read && 'problem' in read && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{read.problem}</p>}
      {read && 'payload' in read && (
        <>
          <pre aria-label="Claims" className={`${BOX} max-h-[260px] overflow-auto`}>{JSON.stringify(read.payload, null, 2)}</pre>
          {read.expires !== undefined && (
            <p className={read.expires < now.getTime() ? 'text-danger text-[13px]/[1.4] font-medium' : MUTED}>
              {read.expires < now.getTime() ? 'Ran out' : 'Runs out'} {relativeTime(read.expires, now.getTime())}
            </p>
          )}
        </>
      )}
      <p className="text-secondary flex items-center gap-2 text-[13px]/[1.4] font-medium">
        <CircleCheck size={18} className="text-success shrink-0" />
        Decoded on this device, never sent
      </p>
    </Card>
  );
}

// ---- Regular expressions

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function RegexTester() {
  const [pattern, setPattern] = useState('/v(\\d+)\\.(\\d+)\\.(\\d+)/g');
  const [text, setText] = useState('Released v8.0.4 after v8.0.3');
  const result = testRegex(pattern, text);
  return (
    <Card title="Regex tester" icon={<Code size={18} className="text-secondary" />}>
      <input aria-label="Pattern" spellCheck={false} value={pattern} onChange={(e) => setPattern(e.target.value)} className={`${BOX} text-accent`} />
      <textarea aria-label="Text to search" rows={2} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} className={`${BOX} resize-y`} />
      {'problem' in result ? (
        <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{result.problem}</p>
      ) : (
        <>
          <p aria-live="polite" className={MUTED}>
            {plural(result.matches.length, 'match', 'matches')}
            {result.groups > 0 && `, ${plural(result.groups, 'group')} each`}
          </p>
          {result.matches.length > 0 && (
            <ul className="flex flex-col gap-1">
              {result.matches.slice(0, 5).map((m, i) => (
                <li key={i} className="font-mono text-xs/[1.5] break-all">
                  <span className="bg-accent-soft text-accent rounded-[4px] px-1">{m.text || '(empty)'}</span>
                  {m.groups.length > 0 && <span className="text-tertiary"> {m.groups.map((g) => g ?? '–').join(', ')}</span>}
                </li>
              ))}
              {result.matches.length > 5 && <li className={MUTED}>and {result.matches.length - 5} more</li>}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

// ---- Quick tools

const TIME_TOOLS: Tool[] = ['Timestamp', 'Cron'];

function QuickTools({ onOpen }: { onOpen: (tool: Tool) => void }) {
  const { convert, time } = deskOptions.use();
  const shown = TOOLS.filter((t) => (TIME_TOOLS.includes(t) ? time : convert));
  return (
    <Card title="Quick tools">
      <div className="flex flex-wrap gap-1.5 pt-1">
        {shown.map((t) => <Chip key={t} selected={false} onClick={() => onOpen(t)}>{t}</Chip>)}
      </div>
    </Card>
  );
}

// ---- Snippets

const SHOW_SNIPPETS = 6;

function Snippets() {
  const { items } = snippetList.use();
  const all = items ?? [];
  return (
    <Card
      title="Snippets"
      icon={<Braces size={18} className="text-secondary" />}
      aside={<Link to="/settings/desk/snippets" className={`${MUTED} hover:text-primary`}>{all.length} saved</Link>}
    >
      {items && all.length === 0 && <p className={`${MUTED} py-row`}>No snippets yet. Save a command you paste every week.</p>}
      <ul className="flex flex-col gap-2.5">
        {all.slice(0, SHOW_SNIPPETS).map((s) => (
          <li key={s.id} className="flex flex-col gap-1.5">
            <span className="text-sm/[1.4] font-medium">{s.title}</span>
            <button
              type="button"
              title="Copy"
              onClick={() => navigator.clipboard.writeText(s.code).then(() => showToast(`${s.title} copied`), () => {})}
              className={`${BOX} hover:inset-ring-strong max-h-[140px] cursor-copy overflow-auto text-left whitespace-pre hover:inset-ring`}
            >
              <span className="sr-only">Copy {s.title}: </span>
              {s.code}
            </button>
          </li>
        ))}
      </ul>
      {all.length > SHOW_SNIPPETS && (
        <Link to="/settings/desk/snippets" className={`${MUTED} hover:text-primary pt-1`}>See all {all.length}</Link>
      )}
    </Card>
  );
}

// ---- Service status

const HEALTH: Record<Health, string> = { working: 'bg-success', slow: 'bg-warning', down: 'bg-danger', unknown: 'bg-strong' };

function ServiceStatus() {
  const status = useQuery({ queryKey: ['desk', 'status'], queryFn: () => Promise.all(SERVICES.map(fetchStatus)), refetchInterval: 5 * 60_000, staleTime: 60_000 });
  return (
    <Card title="Service status" icon={<Cloud size={18} className="text-secondary" />}>
      <ul>
        {(status.data ?? SERVICES.map((s) => ({ ...s, health: 'unknown' as Health, words: '' }))).map((s) => (
          <li key={s.name} className="py-row flex items-center gap-2.5">
            <span aria-hidden className={`size-2 shrink-0 rounded-full ${HEALTH[s.health]}`} />
            <a href={s.url} target="_blank" rel="noreferrer" className="flex-1 text-sm/[1.4] font-medium hover:underline">{s.name}</a>
            <span className={`${MUTED} truncate`}>{status.data ? s.words : 'Asking…'}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
