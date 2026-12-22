import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { calendarOptions } from '@/lib/calendar';
import { ANALOG_FACES, ARC_STYLES, clockStore, DIGITAL_FACES } from '@/lib/clock';
import { deskOptions } from '@/lib/desk';
import { aiList, aiOptions, bookmarkList, bookmarkOptions, engineList } from '@/lib/lists';
import { type ChangeEvery, quoteOptions } from '@/lib/quotes';
import { showToast } from '@/lib/toast';
import { toolStore } from '@/lib/tools';
import { BUILT_IN, wallpaperStore } from '@/lib/wallpaper';
import { homeStore, isDefault, resetWidgets, restore, setWidget, snapshot, turnEverythingOff, type Widget, widgetsOn } from '@/lib/widgets';
import { Button, Card, SettingRow, Toggle } from '../ui/controls';
import { SettingsPage } from './SettingsShell';

const EVERY: Record<ChangeEvery, string> = {
  tab: 'changes with each new tab',
  half: 'changes every 30 minutes',
  hour: 'changes every hour',
  day: 'changes every day',
};

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Re-reads every switch when any of the stores behind them changes. */
function useWidgets() {
  homeStore.use();
  toolStore.use();
  aiOptions.use();
  quoteOptions.use();
  bookmarkOptions.use();
  deskOptions.use();
  wallpaperStore.use();
  calendarOptions.use();
  clockStore.use();
  return widgetsOn();
}

export function WidgetsPage() {
  const navigate = useNavigate();
  const on = useWidgets();
  const clock = clockStore.get();
  const { home: calendarHome, onArc } = calendarOptions.get();
  const { every } = quoteOptions.get();
  const { kind } = wallpaperStore.get();
  const { items: engines = [] } = engineList.use();
  const { items: ai = [] } = aiList.use();
  const { items: bookmarks = [] } = bookmarkList.use();

  const face = clock.kind === 'digital' ? `${DIGITAL_FACES[clock.digital].name} digital face` : `${ANALOG_FACES[clock.analog].name} analog face`;
  const others = engines.length - 1;
  const wallpaper = kind === 'upload' ? 'Your image' : kind === 'daily' ? 'A new picture every day, from Unsplash' : kind === 'ridgeline' ? BUILT_IN.ridgeline.name : 'Uses the theme colour when off';

  const home: [Widget, string, string][] = [
    ['clock', 'Clock', face],
    ['dayArc', 'Day arc', `${ARC_STYLES[clock.arcStyle].name} style${onArc ? ', with events and alarms' : ''}`],
    ['search', 'Search', engines[0] ? `${engines[0].name}${others > 0 ? `, plus ${count(others, 'other engine')}` : ''}` : 'No search engines yet'],
    ['ai', 'AI links', `Top left, ${count(ai.length, 'link')}`],
    ['quotes', 'Quotes', `Top right, ${EVERY[every]}`],
    ['bookmarks', 'Bookmarks', `Bottom left, ${count(bookmarks.length, 'link')}`],
    ['glance', 'Glance line', 'Tasks, reviews and build status'],
    ['wallpaper', 'Wallpaper', wallpaper],
  ];
  const dock: [Widget, string, string][] = [
    ['calendar', 'Calendar', calendarHome === 'always' ? 'Always open beside the clock' : 'Opens on hover'],
    ['notes', 'Notes', 'Markdown in your Helios folder'],
    ['ideas', 'Ideas', 'Boards, groups and prompts'],
    ['tasks', 'Tasks', 'Quick add with dates and tags'],
    ['timer', 'Timer and alarms', 'Rings while the browser is open'],
    ['desk', 'Developer desk', 'Reviews, servers, converters'],
    ['status', 'Service status', 'GitHub, npm and Vercel'],
  ];

  const change = (what: string, run: () => void) => {
    const before = snapshot();
    run();
    showToast(what, () => restore(before));
  };

  const row = ([id, title, detail]: [Widget, string, string]) =>
    // The day arc's own settings are in Clock, so its name leads there.
    id === 'dayArc' ? (
      <div key={id} className="py-row flex items-center gap-md">
        <Link to="/settings/clock" className="group flex min-w-0 flex-1 flex-col gap-0.5 font-medium">
          <span className="flex items-center gap-1 text-sm/[1.4]">
            {title}
            <ChevronRight size={14} className="text-tertiary group-hover:text-primary" />
          </span>
          <span className="text-tertiary text-[13px]/[1.4]">{detail}</span>
        </Link>
        <Toggle label={title} checked={on[id]} onChange={(v) => setWidget(id, v)} />
      </div>
    ) : (
      <SettingRow key={id} title={title} detail={detail} checked={on[id]} onChange={(v) => setWidget(id, v)} />
    );

  return (
    <SettingsPage title="Widgets" action={<Button onClick={() => void navigate({ to: '/', search: { arrange: true } })}>Arrange on Home</Button>}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(380px,1fr))] items-start gap-[18px]">
        <Card title="On your Home tab">{home.map(row)}</Card>
        <Card title="Tools in the dock">{dock.map(row)}</Card>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button disabled={isDefault(on, calendarHome)} onClick={() => change('Widgets are back to how Helios starts', resetWidgets)}>
          Reset to defaults
        </Button>
        <Button look="ghost" onClick={() => change('Everything but the clock and search is off', turnEverythingOff)}>
          Turn everything off
        </Button>
      </div>
    </SettingsPage>
  );
}
