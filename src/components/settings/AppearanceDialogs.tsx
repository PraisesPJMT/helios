import { Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { appearanceStore, CUSTOM_DARK, CUSTOM_LIGHT, DAY_THEMES, type DayTheme, NIGHT_THEMES, type NightTheme, themeName, themeStyle } from '@/lib/appearance';
import { SettingRow } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

const DAYS: DayTheme[] = [...(Object.keys(DAY_THEMES) as DayTheme[]), CUSTOM_LIGHT];
const NIGHTS: NightTheme[] = [...(Object.keys(NIGHT_THEMES) as NightTheme[]), CUSTOM_DARK];

export function MixPairDialog({ onClose }: { onClose: () => void }) {
  const saved = appearanceStore.get();
  const [day, setDay] = useState(saved.day);
  const [night, setNight] = useState(saved.night);
  return (
    <Dialog
      title="Mix your own pair"
      detail="Any light theme for day, any dark theme for night."
      action={`Use ${themeName(day)} and ${themeName(night)}`}
      width={640}
      onSave={() => appearanceStore.set({ day, night })}
      onClose={onClose}
    >
      <ThemeRow title="Day" icon={<Sun size={18} />} themes={DAYS} value={day} onChange={setDay} />
      <ThemeRow title="Night" icon={<Moon size={18} />} themes={NIGHTS} value={night} onChange={setNight} />
    </Dialog>
  );
}

interface ThemeRowProps<T extends string> {
  title: string;
  icon: ReactNode;
  themes: T[];
  value: T;
  onChange: (theme: T) => void;
}

function ThemeRow<T extends DayTheme | NightTheme>({ title, icon, themes, value, onChange }: ThemeRowProps<T>) {
  const appearance = appearanceStore.use();
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-base/[1.35] font-semibold">{title}</h3>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
        {themes.map((theme) => {
          const selected = theme === value;
          return (
            <button
              key={theme}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(theme)}
              className={`flex cursor-pointer flex-col gap-1.5 text-left text-[13px]/[1.4] font-medium ${selected ? 'text-primary' : 'text-secondary'}`}
            >
              {/* The border uses the page's own theme, so it sits outside the preview's. */}
              <span
                className={`rounded-control relative w-full overflow-hidden after:absolute after:inset-0 after:rounded-[inherit] ${
                  selected ? 'after:border-[2.5px] after:border-primary' : 'after:border-strong after:border'
                }`}
              >
                <span data-theme={theme} style={themeStyle(appearance, theme)} className="bg-canvas flex h-[72px] flex-col gap-2 p-[13px]">
                  <span className="text-secondary">{icon}</span>
                  <i className="bg-primary h-1.5 w-[75%] shrink-0 rounded-[3px]" />
                  <i className="bg-tertiary h-1.5 w-[50%] shrink-0 rounded-[3px]" />
                </span>
              </span>
              {themeName(theme)}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function SetTimesDialog({ onClose }: { onClose: () => void }) {
  const saved = appearanceStore.get();
  const [dayStart, setDayStart] = useState(saved.dayStart);
  const [nightStart, setNightStart] = useState(saved.nightStart);
  const [focusDark, setFocusDark] = useState(saved.focusDark);
  const [fade, setFade] = useState(saved.fade);
  const [error, setError] = useState('');

  const save = () => {
    if (dayStart === nightStart) {
      setError('Both start at the same time. Your old times are still in use. Change one, then save.');
      return false;
    }
    appearanceStore.set({ dayStart, nightStart, focusDark, fade, schedule: 'times' });
  };

  return (
    <Dialog
      title="Set your own times"
      detail="Useful if you start before the sun does."
      action="Save times"
      width={480}
      icon={
        <div className="flex gap-2.5">
          {[Sunrise, Sunset].map((Icon, i) => (
            <span key={i} className="bg-inset rounded-tile grid size-12 place-items-center"><Icon size={24} /></span>
          ))}
        </div>
      }
      onSave={save}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field type="time" required label="Day theme starts" value={dayStart} onChange={setDayStart} />
        <Field type="time" required label="Night theme starts" value={nightStart} onChange={setNightStart} />
      </div>
      {error && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{error}</p>}
      <SettingRow title="Fade between them" detail="Changes over 30 minutes" checked={fade} onChange={setFade} />
      <SettingRow title="Stay dark in focus mode" detail="Until the session ends" checked={focusDark} onChange={setFocusDark} />
    </Dialog>
  );
}
