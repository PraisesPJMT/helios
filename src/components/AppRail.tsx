import { Link } from '@tanstack/react-router';
import { Calendar, Lightbulb, ListChecks, NotebookPen, Settings, Sun, Terminal, Timer } from 'lucide-react';

const TILE = 'rounded-tile grid size-11 shrink-0 place-items-center border border-transparent text-secondary';

// Same order as the dock on Home. Turn each one into a Link when its tool is built.
const TOOLS = [
  ['Calendar', Calendar],
  ['Notes', NotebookPen],
  ['Ideas', Lightbulb],
  ['Tasks', ListChecks],
  ['Timer and alarms', Timer],
  ['Developer desk', Terminal],
] as const;

export function AppRail() {
  return (
    <nav
      aria-label="Tools"
      className="bg-surface border-subtle flex w-[76px] shrink-0 flex-col items-center gap-1.5 overflow-y-auto border-r py-6"
    >
      <Link to="/" aria-label="Home" title="Home" className={`${TILE} hover:text-primary`}>
        <Sun size={20} />
      </Link>
      <hr className="border-subtle w-6 shrink-0" />
      {TOOLS.map(([name, Icon]) => (
        <span key={name} role="img" aria-label={`${name}, not built yet`} title={`${name}: not built yet`} className={`${TILE} opacity-40`}>
          <Icon size={20} />
        </span>
      ))}
      <Link
        to="/settings"
        aria-label="Settings"
        title="Settings"
        className={`${TILE} hover:text-primary mt-auto`}
        activeProps={{ className: '!bg-accent-soft !border-accent !text-accent' }}
      >
        <Settings size={20} />
      </Link>
    </nav>
  );
}
