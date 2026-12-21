import { CircleCheck, Moon, Plus, Sun } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import {
  type Appearance, appearanceStore, type DayTheme, dayTimes, findPlace, type NightTheme, PAIRS, placeStore,
} from '@/lib/appearance';
import { clockStore } from '@/lib/clock';
import { formatMinutes } from '@/lib/time';
import { useNow } from '@/lib/use-now';
import { useTheme } from '@/lib/use-theme';
import { Button, Chip } from '../ui/controls';
import { MixPairDialog, SetTimesDialog } from './AppearanceDialogs';
import { SettingsPage } from './SettingsShell';

const ACCENTS = { sun: 'Sun', indigo: 'Indigo', rose: 'Rose', sky: 'Sky', mint: 'Mint', mono: 'Mono' };
const ROUNDNESS = { sharp: 'Sharp', soft: 'Soft', round: 'Round', pill: 'Pill' };
const DENSITY = {
  compact: { name: 'Compact', gap: 'gap-1' },
  cozy: { name: 'Cozy', gap: 'gap-[7px]' },
  spacious: { name: 'Spacious', gap: 'gap-[11px]' },
};

const entries = <K extends string, V>(o: Record<K, V>) => Object.entries(o) as [K, V][];
export const themeName = (theme: string) => theme[0]!.toUpperCase() + theme.slice(1);

export function AppearancePage() {
  const appearance = appearanceStore.use();
  const { set } = appearanceStore;
  const [dialog, setDialog] = useState<'mix' | 'times' | null>(null);
  const theme = useTheme();
  const { day, night, accent, roundness, density } = appearance;
  const mixed = !Object.values(PAIRS).some((p) => p.day === day && p.night === night);

  return (
    <SettingsPage title="Appearance" action={<Button disabled title="Not built yet">Wallpaper</Button>}>
      <Section title="Day and night pair">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(270px,1fr))] gap-x-[18px] gap-y-3.5">
          {entries(PAIRS).map(([id, pair]) => (
            <PairCard
              key={id}
              name={pair.name}
              detail={`${themeName(pair.day)} and ${themeName(pair.night)}`}
              selected={pair.day === day && pair.night === night}
              onClick={() => set({ day: pair.day, night: pair.night })}
            >
              <Halves day={pair.day} night={pair.night} />
            </PairCard>
          ))}
          <PairCard
            name="Mix your own"
            detail={mixed ? `${themeName(day)} and ${themeName(night)}` : undefined}
            selected={mixed}
            onClick={() => setDialog('mix')}
          >
            {mixed ? (
              <Halves day={day} night={night} />
            ) : (
              <span className="text-secondary flex flex-1 flex-col items-center justify-center gap-2 text-sm/[1.4] font-medium">
                <Plus size={22} />
                Pick any two themes
              </span>
            )}
          </PairCard>
        </div>
      </Section>

      <Schedule appearance={appearance} onSetTimes={() => setDialog('times')} />

      <div className="flex flex-wrap gap-x-9 gap-y-[18px]">
        <Section title="Accent">
          <div className="flex gap-2.5">
            {entries(ACCENTS).map(([id, name]) => (
              // The theme is repeated here because it picks the light or dark shade of each accent.
              <button
                key={id}
                type="button"
                data-theme={theme}
                data-accent={id}
                aria-label={name}
                title={name}
                aria-pressed={accent === id}
                onClick={() => set({ accent: id })}
                className={`grid size-[38px] cursor-pointer place-items-center rounded-full border-2 ${
                  accent === id ? 'border-accent' : 'border-transparent'
                }`}
              >
                <i className="bg-accent size-7 rounded-full" />
              </button>
            ))}
          </div>
        </Section>

        <Section title="Roundness">
          <div className="flex gap-2.5">
            {entries(ROUNDNESS).map(([id, name]) => (
              <Sample key={id} name={name} selected={roundness === id} onClick={() => set({ roundness: id })}>
                <span data-roundness={id} className={`rounded-control h-[46px] w-[70px] ${sampleBox(roundness === id)}`} />
              </Sample>
            ))}
          </div>
        </Section>

        <Section title="Spacing">
          <div className="flex gap-2.5">
            {entries(DENSITY).map(([id, { name, gap }]) => (
              <Sample key={id} name={name} selected={density === id} onClick={() => set({ density: id })}>
                <span
                  className={`flex h-[46px] w-[76px] flex-col items-center justify-center rounded-[10px] ${gap} ${sampleBox(density === id)}`}
                >
                  {[0, 1, 2].map((i) => (
                    <i key={i} className={`h-[3px] w-[46px] rounded-[2px] ${density === id ? 'bg-accent' : 'bg-tertiary'}`} />
                  ))}
                </span>
              </Sample>
            ))}
          </div>
        </Section>
      </div>

      {dialog === 'mix' && <MixPairDialog onClose={() => setDialog(null)} />}
      {dialog === 'times' && <SetTimesDialog onClose={() => setDialog(null)} />}
    </SettingsPage>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base/[1.35] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Schedule({ appearance, onSetTimes }: { appearance: Appearance; onSetTimes: () => void }) {
  const { schedule } = appearance;
  const { place } = placeStore.use();
  const { hour24 } = clockStore.use();
  const now = useNow();
  const [search, setSearch] = useState<'idle' | 'finding' | 'failed'>('idle');

  const choose = (next: Appearance['schedule']) => {
    setSearch('idle');
    appearanceStore.set({ schedule: next });
  };

  const followSun = async () => {
    // A known place works at once. It is still looked up again, in case the computer has moved.
    if (place) choose('sun');
    else setSearch('finding');
    try {
      placeStore.set({ place: await findPlace() });
      if (!place) choose('sun');
    } catch {
      if (!place) setSearch('failed');
    }
  };

  const { day, night } = dayTimes(appearance, now, place);
  const at = (time: number) => formatMinutes(time, hour24);
  const status = {
    sun: !place
      ? `No location on this computer yet, so the set times are used: day from ${at(day)}, night from ${at(night)}. Press Sunrise to sunset to look it up.`
      : night - day === 1440
        ? 'Today: the sun does not set. Location stays on this computer.'
        : night === day
          ? 'Today: the sun does not rise. Location stays on this computer.'
          : `Today: day from ${at(day)}, night from ${at(night)}. Location stays on this computer.`,
    system: 'Day or night, whichever this computer is set to.',
    times: `Day from ${at(day)}, night from ${at(night)}.`,
    day: `Stays on ${themeName(appearance.day)}.`,
    night: `Stays on ${themeName(appearance.night)}.`,
  }[schedule];

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-base/[1.35] font-semibold">When to switch</h2>
      <div className="flex flex-wrap gap-2">
        <Chip selected={schedule === 'sun'} onClick={followSun}>Sunrise to sunset</Chip>
        <Chip selected={schedule === 'system'} onClick={() => choose('system')}>Follow this computer</Chip>
        <Chip selected={schedule === 'times'} aria-haspopup="dialog" onClick={onSetTimes}>Set times</Chip>
        <Chip selected={schedule === 'day'} onClick={() => choose('day')}>Always day</Chip>
        <Chip selected={schedule === 'night'} onClick={() => choose('night')}>Always night</Chip>
      </div>
      <p role="status" className={`text-[13px]/[1.4] font-medium ${search === 'failed' ? 'text-danger' : 'text-tertiary'}`}>
        {search === 'finding'
          ? 'Looking up your location. Your browser may ask first.'
          : search === 'failed'
            ? 'Helios could not get your location. Your theme has not changed. Allow location for this page and press Sunrise to sunset again, or press Set times.'
            : status}
      </p>
    </section>
  );
}

interface PairCardProps {
  name: string;
  detail?: string;
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}

function PairCard({ name, detail, selected, onClick, children }: PairCardProps) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="group flex cursor-pointer flex-col gap-2 text-left">
      <span
        className={`rounded-card relative flex h-[112px] w-full overflow-hidden after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] ${
          selected
            ? 'after:border-[2.5px] after:border-accent'
            : `after:border-strong after:border ${detail ? '' : 'after:border-dashed'}`
        }`}
      >
        {children}
      </span>
      <span className="flex items-center gap-[7px] text-sm/[1.4] font-medium">
        {selected && <CircleCheck size={16} className="text-accent" />}
        <span className={selected ? 'text-accent' : ''}>{name}</span>
        {detail && <span className="text-tertiary text-[13px]">{detail}</span>}
      </span>
    </button>
  );
}

function Halves({ day, night }: { day: DayTheme; night: NightTheme }) {
  return [day, night].map((theme) => (
    <span key={theme} data-theme={theme} className="bg-canvas flex flex-1 flex-col gap-[9px] p-3.5">
      {theme === day ? <Sun size={18} className="text-accent" /> : <Moon size={18} className="text-accent" />}
      <span className="bg-surface border-subtle flex flex-col gap-1.5 rounded-lg border p-2.5">
        <i className="h-1.5 w-[80%] rounded-[3px] bg-primary" />
        <i className="h-1.5 w-[58%] rounded-[3px] bg-tertiary" />
      </span>
      <i className="bg-accent h-2.5 w-11 rounded-[5px]" />
    </span>
  ));
}

const sampleBox = (selected: boolean) =>
  selected ? 'bg-accent-soft border-2 border-accent' : 'bg-surface border border-strong';

function Sample({ name, selected, onClick, children }: Omit<PairCardProps, 'detail'>) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex cursor-pointer flex-col items-center gap-1.5 text-[13px]/[1.4] font-medium ${selected ? 'text-accent' : 'text-secondary'}`}
    >
      {children}
      {name}
    </button>
  );
}
