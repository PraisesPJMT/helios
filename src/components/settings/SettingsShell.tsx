import { Link, type LinkProps, Outlet } from '@tanstack/react-router';
import {
  Bookmark, Calendar, Clock, Command, LayoutGrid, type LucideIcon, Palette, Quote, RefreshCw, Search, MessageSquareText, Terminal, Timer,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { AppRail } from '../AppRail';

// Sections without a `to` are designed but not built. Add the route here when one is.
const SECTIONS: { name: string; icon: LucideIcon; to?: LinkProps['to'] }[] = [
  { name: 'Appearance', icon: Palette, to: '/settings/appearance' },
  { name: 'Clock', icon: Clock, to: '/settings/clock' },
  { name: 'Widgets', icon: LayoutGrid, to: '/settings/widgets' },
  { name: 'Search engines', icon: Search, to: '/settings/search-engines' },
  { name: 'AI links', icon: MessageSquareText, to: '/settings/ai-links' },
  { name: 'Bookmarks', icon: Bookmark, to: '/settings/bookmarks' },
  { name: 'Quotes', icon: Quote, to: '/settings/quotes' },
  { name: 'Calendar', icon: Calendar, to: '/settings/calendar' },
  { name: 'Timer and alarms', icon: Timer, to: '/settings/timer' },
  { name: 'Developer desk', icon: Terminal, to: '/settings/desk' },
  { name: 'Storage and sync', icon: RefreshCw, to: '/settings/storage' },
  { name: 'Shortcuts', icon: Command, to: '/settings/shortcuts' },
];

const ITEM = 'h-control rounded-control flex shrink-0 items-center gap-3 px-3 text-sm/[1.4] font-medium text-secondary';

export function SettingsShell() {
  return (
    <div className="flex h-dvh">
      <AppRail />
      <nav
        aria-label="Settings"
        className="bg-surface border-subtle flex w-[264px] shrink-0 flex-col gap-[3px] overflow-y-auto border-r px-4 py-8"
      >
        <p className="font-display px-3 pb-4 text-[28px]/[1.2] font-medium tracking-[-0.01em]">Settings</p>
        {SECTIONS.map(({ name, icon: Icon, to }) =>
          to ? (
            <Link
              key={name}
              to={to}
              className={`${ITEM} hover:text-primary`}
              activeProps={{ className: '!bg-inset !text-primary font-semibold' }}
            >
              <Icon size={18} />
              {name}
            </Link>
          ) : (
            <span key={name} title="Not built yet" className={`${ITEM} opacity-40`}>
              <Icon size={18} />
              {name}
              <span className="sr-only">, not built yet</span>
            </span>
          ),
        )}
      </nav>
      <Outlet />
    </div>
  );
}

export function SettingsPage({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) {
  return (
    <main className="min-w-0 flex-1 overflow-y-auto px-10 py-8">
      <div className="flex max-w-[1020px] flex-col gap-[18px]">
        <div className="flex h-12 items-center justify-between">
          <h1 className="font-display text-[44px]/[1.1] font-medium tracking-[-0.02em]">{title}</h1>
          {action}
        </div>
        {children}
      </div>
    </main>
  );
}
