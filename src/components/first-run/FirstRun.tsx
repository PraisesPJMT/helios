import { useNavigate } from '@tanstack/react-router';
import {
  Calendar, CircleCheck, Cloud, Folder, Globe, Lightbulb, ListChecks, type LucideIcon, NotebookPen, Quote, Terminal, Timer,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { appearanceStore, DAY_THEMES, darkTheme, lightTheme, NIGHT_THEMES, PAIRS } from '@/lib/appearance';
import { calendarOptions } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { deskOptions } from '@/lib/desk';
import { firstRunStore, greeting } from '@/lib/first-run';
import { canUseFolder, chooseFolder } from '@/lib/folder';
import { applyOpsis, type FromOpsis, readOpsis } from '@/lib/opsis';
import { quoteOptions } from '@/lib/quotes';
import { showToast } from '@/lib/toast';
import { toolStore } from '@/lib/tools';
import { useNow } from '@/lib/use-now';
import { ClockStage } from '../clock/ClockStage';
import { Halves, Preview, ThemeCard, themeName } from '../settings/AppearancePage';
import { Button, Chip, Toggle } from '../ui/controls';

const STEPS = 4;

/** The four screens a new install starts with: welcome, theme, tools and where the work lives. */
export function FirstRun() {
  const [step, setStep] = useState(0);
  // Kept here, so going back and forth keeps what was switched.
  const [choices, setChoices] = useState(currentChoices);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  // Screen readers hear the new heading; the first one is read with the page.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);

  const next = () => setStep((s) => Math.min(s + 1, STEPS - 1));
  const back = () => setStep((s) => Math.max(s - 1, 0));

  return (
    <main className="bg-canvas flex min-h-dvh flex-col items-center px-8 pt-[77px] pb-[77px]">
      <Progress step={step} />
      <div className="flex w-full flex-1 items-center justify-center pt-10">
        <div className="flex w-[920px] max-w-full flex-col items-center gap-[26px]">
          {step === 0 && <Welcome heading={heading} onNext={next} />}
          {step === 1 && <Theme heading={heading} onNext={next} onBack={back} />}
          {step === 2 && <Tools heading={heading} on={choices} onChange={setChoices} onNext={next} onBack={back} />}
          {step === 3 && <Where heading={heading} onBack={back} />}
        </div>
      </div>
    </main>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <ol aria-label={`Step ${step + 1} of ${STEPS}`} className="relative h-[30px] w-[480px] max-w-full shrink-0">
      <span aria-hidden className="bg-strong absolute inset-x-0 top-1/2 h-px" />
      {Array.from({ length: STEPS }, (_, i) => (
        <li
          key={i}
          aria-current={i === step ? 'step' : undefined}
          style={{ left: `${(i / (STEPS - 1)) * 100}%` }}
          className={`absolute top-1/2 -translate-1/2 rounded-full ${i === step ? 'size-[30px]' : 'size-2.5'} ${i <= step ? 'bg-accent' : 'bg-strong'}`}
        />
      ))}
    </ol>
  );
}

type Heading = React.RefObject<HTMLHeadingElement | null>;

function Title({ heading, title, children }: { heading: Heading; title: string; children: ReactNode }) {
  return (
    <div className="flex w-full flex-col items-center gap-2 text-center">
      <h1 ref={heading} tabIndex={-1} className="font-display text-[44px]/[1.1] font-medium tracking-[-0.02em] outline-none">
        {title}
      </h1>
      <p className="text-secondary text-[17px]/[1.55]">{children}</p>
    </div>
  );
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-2.5">{children}</div>;
}

// ---- 1. Welcome

function Welcome({ heading, onNext }: { heading: Heading; onNext: () => void }) {
  const now = useNow();
  const clock = clockStore.use();
  const [problem, setProblem] = useState('');

  const bring = () => {
    const found = readOpsis();
    if (!found) {
      setProblem('Helios cannot see the settings Opsis saved, as they belong to Opsis. Nothing has changed. Press Get started to set Helios up here.');
      return;
    }
    applyOpsis(found);
    showToast(broughtText(found));
    onNext();
  };

  return (
    <>
      <Title heading={heading} title={greeting(now)}>
        Helios puts your day, your work and your search on every new tab.
      </Title>
      <div className="w-[720px] max-w-full pb-5">
        <ClockStage clock={{ ...clock, dayArc: true }} now={now} />
      </div>
      <Actions>
        <Button look="primary" onClick={onNext}>Get started</Button>
        <Button look="ghost" onClick={bring}>Bring settings from Opsis</Button>
      </Actions>
      {problem && (
        <p role="status" className="text-secondary max-w-[560px] text-center text-[13px]/[1.4] font-medium">
          {problem}
        </p>
      )}
    </>
  );
}

function broughtText(from: FromOpsis): string {
  const parts = [
    Object.keys(from.appearance).length > 0 && 'theme',
    from.clock.kind && 'clock',
    from.engines && `${from.engines.length} search engines`,
    from.aiLinks && `${from.aiLinks.length} AI links`,
    from.bookmarks && `${from.bookmarks.length} bookmarks`,
  ].filter((p): p is string => !!p);
  if (parts.length === 0) return 'Opsis had nothing Helios could use';
  const last = parts.pop()!;
  return `Brought from Opsis: ${parts.length > 0 ? `${parts.join(', ')} and ${last}` : last}`;
}

// ---- 2. Theme

function Theme({ heading, onNext, onBack }: { heading: Heading; onNext: () => void; onBack: () => void }) {
  const appearance = appearanceStore.use();
  const { set } = appearanceStore;
  const { mode, day, night } = appearance;

  return (
    <>
      <Title heading={heading} title="Choose your theme">
        {mode === 'pair'
          ? 'The light theme runs from sunrise to sunset. Its partner takes over after dark.'
          : 'It stays the same all day. You can change it later in Settings, Appearance.'}
      </Title>
      <div className="flex w-full flex-col items-center gap-5">
        <div className="flex flex-wrap justify-center gap-2">
          <Chip selected={mode === 'pair'} onClick={() => set({ mode: 'pair' })}>Day and night pair</Chip>
          <Chip selected={mode === 'light'} onClick={() => set({ mode: 'light' })}>One light theme</Chip>
          <Chip selected={mode === 'dark'} onClick={() => set({ mode: 'dark' })}>One dark theme</Chip>
        </div>
        <div className="flex flex-wrap justify-center gap-4">
          {mode === 'pair' &&
            Object.entries(PAIRS).map(([id, pair]) => (
              <Card key={id}>
                <ThemeCard
                  tall
                  name={pair.name}
                  detail={`${themeName(pair.day)} and ${themeName(pair.night)}`}
                  selected={pair.day === day && pair.night === night}
                  onClick={() => set({ day: pair.day, night: pair.night })}
                >
                  <Halves day={pair.day} night={pair.night} />
                </ThemeCard>
              </Card>
            ))}
          {mode === 'light' &&
            (Object.entries(DAY_THEMES) as [keyof typeof DAY_THEMES, string][]).map(([theme, detail]) => (
              <Card key={theme}>
                <ThemeCard tall name={themeName(theme)} detail={detail} selected={theme === lightTheme(appearance)} onClick={() => set({ light: theme })}>
                  <Preview theme={theme} wide />
                </ThemeCard>
              </Card>
            ))}
          {mode === 'dark' &&
            (Object.entries(NIGHT_THEMES) as [keyof typeof NIGHT_THEMES, string][]).map(([theme, detail]) => (
              <Card key={theme}>
                <ThemeCard tall name={themeName(theme)} detail={detail} selected={theme === darkTheme(appearance)} onClick={() => set({ dark: theme })}>
                  <Preview theme={theme} wide />
                </ThemeCard>
              </Card>
            ))}
        </div>
      </div>
      <Actions>
        <Button look="primary" onClick={onNext}>Continue</Button>
        <Button look="ghost" onClick={onBack}>Back</Button>
      </Actions>
    </>
  );
}

const Card = ({ children }: { children: ReactNode }) => <div className="flex w-[286px] flex-col">{children}</div>;

// ---- 3. Tools

type Choice = 'calendar' | 'notes' | 'ideas' | 'tasks' | 'timer' | 'desk' | 'quotes' | 'status';

const TOOLS: [Choice, string, string, LucideIcon][] = [
  ['calendar', 'Calendar', 'Events on the day arc', Calendar],
  ['notes', 'Notes', 'Markdown in your folder', NotebookPen],
  ['ideas', 'Ideas', 'A board for loose thoughts', Lightbulb],
  ['tasks', 'Tasks', 'Quick add with dates', ListChecks],
  ['timer', 'Timer and alarms', 'Focus and reminders', Timer],
  ['desk', 'Developer desk', 'Reviews, servers, snippets', Terminal],
  ['quotes', 'Quotes', 'A line at the top right', Quote],
  ['status', 'Service status', 'GitHub, npm and more', Cloud],
];

/** What the switches start as: what is on now, except service status, which reads other sites. */
function currentChoices(): Record<Choice, boolean> {
  return {
    ...toolStore.get(),
    calendar: calendarOptions.get().home !== 'off',
    quotes: quoteOptions.get().onHome,
    status: false,
  };
}

function saveChoices({ calendar, quotes, status, ...tools }: Record<Choice, boolean>) {
  toolStore.set(tools);
  const { home } = calendarOptions.get();
  if (calendar !== (home !== 'off')) calendarOptions.set({ home: calendar ? 'hover' : 'off' });
  quoteOptions.set({ onHome: quotes });
  deskOptions.set({ status });
}

interface ToolsProps {
  heading: Heading;
  on: Record<Choice, boolean>;
  onChange: (on: Record<Choice, boolean>) => void;
  onNext: () => void;
  onBack: () => void;
}

function Tools({ heading, on, onChange, onNext, onBack }: ToolsProps) {
  return (
    <>
      <Title heading={heading} title="What do you want on hand?">
        Turn on what you will use. You can change this later in Settings, Widgets.
      </Title>
      <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-3.5">
        {TOOLS.map(([id, name, detail, Icon]) => (
          <label key={id} className="bg-surface border-subtle rounded-card flex cursor-pointer items-center gap-3.5 border px-[18px] py-3.5">
            <Icon size={22} className="text-accent shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 font-medium">
              <span className="text-sm/[1.4]">{name}</span>
              <span className="text-tertiary text-[13px]/[1.4]">{detail}</span>
            </span>
            <Toggle checked={on[id]} onChange={(checked) => onChange({ ...on, [id]: checked })} />
          </label>
        ))}
      </div>
      <Actions>
        <Button
          look="primary"
          onClick={() => {
            saveChoices(on);
            onNext();
          }}
        >
          Continue
        </Button>
        <Button look="ghost" onClick={onBack}>Back</Button>
      </Actions>
    </>
  );
}

// ---- 4. Where the work lives

type Where = 'helios' | 'other' | 'browser';

function Where({ heading, onBack }: { heading: Heading; onBack: () => void }) {
  const navigate = useNavigate();
  const folders = canUseFolder();
  const [where, setWhere] = useState<Where>(folders ? 'helios' : 'browser');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const finish = async () => {
    setProblem('');
    if (where !== 'browser') {
      setBusy(true);
      // The browser's own window opens on Documents. Choosing it there makes a Helios folder inside.
      const chosen = await chooseFolder(where === 'helios' ? 'Helios' : undefined).catch(() => null);
      setBusy(false);
      if (chosen === false) return;
      if (chosen === null) {
        setProblem('That folder could not be used. Everything is still in this browser. Choose another folder, or keep it in the browser for now.');
        return;
      }
    }
    firstRunStore.set({ done: true });
    void navigate({ to: '/', replace: true });
  };

  const options: [Where, string, string, LucideIcon][] = [
    ['helios', '~/Documents/Helios', 'New folder, recommended', Folder],
    ['other', 'Choose another folder', 'Any folder you can write to', Folder],
    ['browser', 'Keep it in the browser', 'Nothing to set up, but clearing browser data removes it', Globe],
  ];

  return (
    <>
      <Title heading={heading} title="Where should your work live?">
        Notes, tasks and boards are plain files on this computer. You can add GitHub or Google Drive later.
      </Title>
      <div role="radiogroup" aria-label="Where your work lives" className="flex w-[560px] max-w-full flex-col gap-3">
        {options.map(([id, name, detail, Icon]) => {
          const selected = where === id;
          const off = id !== 'browser' && !folders;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={off}
              onClick={() => setWhere(id)}
              className={`rounded-control flex cursor-pointer items-center gap-3.5 border px-4 py-3.5 text-left disabled:cursor-default disabled:opacity-50 ${
                selected ? 'bg-accent-soft border-accent' : 'bg-surface border-strong'
              }`}
            >
              <Icon size={22} className={`shrink-0 ${selected ? 'text-accent' : 'text-secondary'}`} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5 font-medium">
                <span className="text-sm/[1.4]">{name}</span>
                <span className="text-secondary text-[13px]/[1.4]">{detail}</span>
              </span>
              {selected && <CircleCheck size={20} className="text-accent shrink-0" />}
            </button>
          );
        })}
        {!folders && (
          <p className="text-tertiary text-[13px]/[1.4] font-medium">
            Firefox does not let Helios write to a folder without a small helper app. Your work stays in this browser until then.
          </p>
        )}
      </div>
      <Actions>
        <Button look="primary" disabled={busy} onClick={() => void finish()}>Finish</Button>
        <Button look="ghost" onClick={onBack}>Back</Button>
      </Actions>
      {problem && (
        <p role="alert" className="text-secondary max-w-[560px] text-center text-[13px]/[1.4] font-medium">
          {problem}
        </p>
      )}
    </>
  );
}
