import { CircleCheck, Moon, Plus, Sun } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import {
  type Appearance, appearanceStore, CUSTOM_DARK, CUSTOM_LIGHT, darkTheme, DAY_THEMES, type DayTheme, dayTimes, findPlace, isLightTheme, lightTheme,
  NIGHT_THEMES, type NightTheme, PAIRS, placeStore, themeName, themeStyle,
} from '@/lib/appearance';
import { normalHex } from '@/lib/colours';
import { clockStore } from '@/lib/clock';
import { formatMinutes } from '@/lib/time';
import { useNow } from '@/lib/use-now';
import { useTheme } from '@/lib/use-theme';
import { Button, Chip } from '../ui/controls';
import { ColourField } from './ColourField';
import { MixPairDialog, SetTimesDialog } from './AppearanceDialogs';
import { SettingsPage } from './SettingsShell';
import { WallpaperDialog } from './WallpaperDialog';

const ACCENTS = { sun: 'Sun', indigo: 'Indigo', rose: 'Rose', sky: 'Sky', mint: 'Mint', mono: 'Mono' };
const ROUNDNESS = { sharp: 'Sharp', soft: 'Soft', round: 'Round', pill: 'Pill' };
const DENSITY = {
  compact: { name: 'Compact', gap: 'gap-1' },
  cozy: { name: 'Cozy', gap: 'gap-[7px]' },
  spacious: { name: 'Spacious', gap: 'gap-[11px]' },
};

export const THEME_GRID = 'grid grid-cols-[repeat(auto-fit,minmax(270px,1fr))] gap-x-[18px] gap-y-3.5';

const entries = <K extends string, V>(o: Record<K, V>) => Object.entries(o) as [K, V][];

export function AppearancePage() {
  const appearance = appearanceStore.use();
  const { set } = appearanceStore;
  const [dialog, setDialog] = useState<'mix' | 'times' | 'wallpaper' | null>(null);
  const theme = useTheme();
  const { mode, day, night, accent, roundness, density } = appearance;
  const mixed = !Object.values(PAIRS).some((p) => p.day === day && p.night === night);

  return (
    <SettingsPage title="Appearance" action={<Button onClick={() => setDialog('wallpaper')}>Wallpaper</Button>}>
      <Section title="Theme">
        <div className="flex flex-wrap gap-2">
          <Chip selected={mode === 'pair'} onClick={() => set({ mode: 'pair' })}>Day and night pair</Chip>
          <Chip selected={mode === 'light'} onClick={() => set({ mode: 'light' })}>One light theme</Chip>
          <Chip selected={mode === 'dark'} onClick={() => set({ mode: 'dark' })}>One dark theme</Chip>
        </div>
        {mode === 'light' && (
          <SingleThemes themes={DAY_THEMES} custom={CUSTOM_LIGHT} value={lightTheme(appearance)} onChange={(light) => set({ light })} />
        )}
        {mode === 'dark' && (
          <SingleThemes themes={NIGHT_THEMES} custom={CUSTOM_DARK} value={darkTheme(appearance)} onChange={(dark) => set({ dark })} />
        )}
        {mode === 'pair' && (
          <div className={THEME_GRID}>
            {entries(PAIRS).map(([id, pair]) => (
              <ThemeCard
                key={id}
                name={pair.name}
                detail={`${themeName(pair.day)} and ${themeName(pair.night)}`}
                selected={pair.day === day && pair.night === night}
                onClick={() => set({ day: pair.day, night: pair.night })}
              >
                <Halves day={pair.day} night={pair.night} />
              </ThemeCard>
            ))}
            <ThemeCard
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
            </ThemeCard>
          </div>
        )}
      </Section>

      {mode === 'pair' && <Schedule appearance={appearance} onSetTimes={() => setDialog('times')} />}

      <div className="flex flex-wrap gap-x-9 gap-y-[18px]">
        <Section title="Accent">
          <div className="flex flex-wrap gap-2.5">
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
                  accent === id ? 'border-primary' : 'border-transparent'
                }`}
              >
                <i className="bg-accent size-7 rounded-full" />
              </button>
            ))}
            <button
              type="button"
              data-theme={theme}
              data-accent="custom"
              style={themeStyle(appearance, theme)}
              aria-label="Your colour"
              title="Your colour"
              aria-pressed={accent === 'custom'}
              onClick={() => set({ accent: 'custom' })}
              className={`grid size-[38px] cursor-pointer place-items-center rounded-full border-2 ${accent === 'custom' ? 'border-primary' : 'border-transparent'}`}
            >
              {/* Shows the picked colour as it would be used, so a too-light one is seen darkened. */}
              <i
                style={{ background: accentShade(appearance, isLightTheme(theme)) }}
                className="border-strong grid size-7 place-items-center rounded-full border border-dashed"
              >
                {accent !== 'custom' && <Plus size={14} className="text-canvas" />}
              </i>
            </button>
          </div>
          {accent === 'custom' && (
            <ColourField
              label="Accent colour"
              value={appearance.customAccent}
              onChange={(customAccent) => set({ customAccent })}
              detail="Made darker on light themes and lighter on dark ones, as far as it must be to stay readable."
            />
          )}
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
                    <i key={i} className={`h-[3px] w-[46px] rounded-[2px] ${density === id ? 'bg-primary' : 'bg-tertiary'}`} />
                  ))}
                </span>
              </Sample>
            ))}
          </div>
        </Section>
      </div>

      {dialog === 'mix' && <MixPairDialog onClose={() => setDialog(null)} />}
      {dialog === 'times' && <SetTimesDialog onClose={() => setDialog(null)} />}
      {dialog === 'wallpaper' && <WallpaperDialog onClose={() => setDialog(null)} />}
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
  }[schedule];

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-base/[1.35] font-semibold">When to switch</h2>
      <div className="flex flex-wrap gap-2">
        <Chip selected={schedule === 'sun'} onClick={followSun}>Sunrise to sunset</Chip>
        <Chip selected={schedule === 'system'} onClick={() => choose('system')}>Follow this computer</Chip>
        <Chip selected={schedule === 'times'} aria-haspopup="dialog" onClick={onSetTimes}>Set times</Chip>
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

interface ThemeCardProps {
  name: string;
  /** First run shows them a little taller. */
  tall?: boolean;
  detail?: string;
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}

export function ThemeCard({ name, detail, selected, onClick, children, tall }: ThemeCardProps) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="group flex cursor-pointer flex-col gap-2 text-left">
      <span
        className={`rounded-card relative flex ${tall ? 'h-[130px]' : 'h-[112px]'} w-full overflow-hidden after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] ${
          selected
            ? 'after:border-[2.5px] after:border-primary'
            : `after:border-strong after:border ${detail ? '' : 'after:border-dashed'}`
        }`}
      >
        {children}
      </span>
      <span className="flex items-center gap-[7px] text-sm/[1.4] font-medium">
        {selected && <CircleCheck size={16} className="text-primary" />}
        <span className={selected ? 'font-semibold' : ''}>{name}</span>
        {detail && <span className="text-tertiary text-[13px]">{detail}</span>}
      </span>
    </button>
  );
}

export function Halves({ day, night }: { day: DayTheme; night: NightTheme }) {
  return (
    <>
      <Preview theme={day} />
      <Preview theme={night} />
    </>
  );
}

export function Preview({ theme, wide }: { theme: DayTheme | NightTheme; wide?: boolean }) {
  const appearance = appearanceStore.use();
  const Icon = isLightTheme(theme) ? Sun : Moon;
  return (
    <span data-theme={theme} style={themeStyle(appearance, theme)} className="bg-canvas flex flex-1 flex-col gap-[9px] p-3.5">
      <Icon size={18} className="text-secondary" />
      <span className="bg-surface border-subtle flex flex-col gap-1.5 rounded-lg border p-2.5">
        <i className={`bg-primary h-1.5 rounded-[3px] ${wide ? 'w-[65%]' : 'w-[80%]'}`} />
        <i className={`bg-tertiary h-1.5 rounded-[3px] ${wide ? 'w-[45%]' : 'w-[58%]'}`} />
      </span>
      <i className="bg-accent h-2.5 w-11 rounded-[5px]" />
    </span>
  );
}

interface SingleThemesProps<T extends DayTheme | NightTheme> {
  tall?: boolean;
  themes: Partial<Record<T, string>>;
  /** The theme made from a picked colour, offered last. */
  custom?: T;
  value: T;
  onChange: (theme: T) => void;
}

export function SingleThemes<T extends DayTheme | NightTheme>({ themes, custom, value, onChange, tall }: SingleThemesProps<T>) {
  const appearance = appearanceStore.use();
  const key = custom === CUSTOM_LIGHT ? 'customLight' : 'customDark';
  return (
    <>
      <div className={THEME_GRID}>
        {(Object.entries(themes) as [T, string][]).map(([theme, detail]) => (
          <ThemeCard key={theme} tall={tall} name={themeName(theme)} detail={detail} selected={theme === value} onClick={() => onChange(theme)}>
            <Preview theme={theme} wide />
          </ThemeCard>
        ))}
        {custom && (
          <ThemeCard tall={tall} name="Your colour" detail={normalHex(appearance[key]) ?? ''} selected={custom === value} onClick={() => onChange(custom)}>
            <Preview theme={custom} wide />
          </ThemeCard>
        )}
      </div>
      {custom && value === custom && (
        <ColourField
          label="Background colour"
          value={appearance[key]}
          onChange={(hex) => appearanceStore.set({ [key]: hex })}
          detail="Helios builds the cards, borders and text around it, and keeps the text readable."
        />
      )}
      <p className="text-tertiary text-[13px]/[1.4] font-medium">
        {themeName(value)} stays on day and night. Choose Day and night pair to switch automatically.
      </p>
    </>
  );
}

/** The custom accent as the page would use it here. */
const accentShade = (a: Appearance, light: boolean) => {
  const hex = normalHex(a.customAccent) ?? '#2563eb';
  return a.accent === 'custom' ? `var(--accent-on-${light ? 'light' : 'dark'})` : hex;
};

const sampleBox = (selected: boolean) =>
  selected ? 'bg-inset border-2 border-primary' : 'bg-surface border border-strong';

function Sample({ name, selected, onClick, children }: Omit<ThemeCardProps, 'detail'>) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex cursor-pointer flex-col items-center gap-1.5 text-[13px]/[1.4] font-medium ${selected ? 'text-primary' : 'text-secondary'}`}
    >
      {children}
      {name}
    </button>
  );
}
