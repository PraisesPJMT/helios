import { Link, type LinkProps } from '@tanstack/react-router';
import { toolOfPath, useToolsOn } from '@/lib/tools';
import { Calendar, Lightbulb, ListChecks, type LucideIcon, NotebookPen, Settings, Sun, Terminal, Timer } from 'lucide-react';

const TILE = 'rounded-tile grid size-11 shrink-0 place-items-center border border-transparent text-secondary';

const ACTIVE = { className: '!bg-accent-soft !border-accent !text-accent' };

// Same order as the dock on Home. A tool without a `to` is designed but not built.
const TOOLS: [name: string, icon: LucideIcon, to?: LinkProps['to']][] = [
  ['Calendar', Calendar, '/calendar'],
  ['Notes', NotebookPen, '/notes'],
  ['Ideas', Lightbulb, '/ideas'],
  ['Tasks', ListChecks, '/tasks'],
  ['Timer and alarms', Timer, '/timer'],
  ['Developer desk', Terminal, '/desk'],
];

export function AppRail() {
  const on = useToolsOn();
  return (
    <nav
      aria-label="Tools"
      className="bg-surface border-subtle flex w-[76px] shrink-0 flex-col items-center gap-1.5 overflow-y-auto border-r py-6"
    >
      <Link to="/" aria-label="Home" title="Home" className={`${TILE} hover:text-primary`}>
        <Sun size={20} />
      </Link>
      <hr className="border-subtle w-6 shrink-0" />
      {TOOLS.filter(([, , to]) => !to || on[toolOfPath(to)!]).map(([name, Icon, to]) =>
        to ? (
          <Link key={name} to={to} aria-label={name} title={name} className={`${TILE} hover:text-primary`} activeProps={ACTIVE}>
            <Icon size={20} />
          </Link>
        ) : (
          <span key={name} role="img" aria-label={`${name}, not built yet`} title={`${name}: not built yet`} className={`${TILE} opacity-40`}>
            <Icon size={20} />
          </span>
        ),
      )}
      <Link
        to="/settings"
        aria-label="Settings"
        title="Settings"
        className={`${TILE} hover:text-primary mt-auto`}
        activeProps={ACTIVE}
      >
        <Settings size={20} />
      </Link>
    </nav>
  );
}
