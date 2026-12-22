import { useNavigate } from '@tanstack/react-router';
import { Plus, X } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { setWidget, type HomeWidget } from '@/lib/widgets';
import { Button } from '../ui/controls';

/** A widget on Home. While arranging, it is outlined and has a button that hides it. */
export function Slot({ arranging, widget, name, className = '', children }: { arranging: boolean; widget: HomeWidget; name: string; className?: string; children: ReactNode }) {
  if (!arranging) return className ? <div className={className}>{children}</div> : <>{children}</>;
  return (
    <div data-slot={widget} className={`outline-accent rounded-control outline-2 outline-offset-[6px] outline-dashed ${className.includes('absolute') ? '' : 'relative'} ${className}`}>
      {children}
      <button
        type="button"
        aria-label={`Hide ${name}`}
        title={`Hide ${name}`}
        onClick={() => setWidget(widget, false)}
        className="bg-accent text-accent-contrast absolute -top-4 -right-4 z-10 grid size-6 cursor-pointer place-items-center rounded-full"
      >
        <X size={14} strokeWidth={2.5} />
      </button>
    </div>
  );
}

export const HOME_NAMES: [HomeWidget, string][] = [
  ['clock', 'Clock'],
  ['dayArc', 'Day arc'],
  ['search', 'Search'],
  ['ai', 'AI links'],
  ['quotes', 'Quotes'],
  ['bookmarks', 'Bookmarks'],
  ['glance', 'Glance line'],
];

/** The bar that ends arranging, and brings back what was hidden. */
export function ArrangeBar({ hidden }: { hidden: HomeWidget[] }) {
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const done = () => navigate({ to: '/', search: {} });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (adding) setAdding(false);
      else done();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    if (!adding) return;
    const away = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && setAdding(false);
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [adding]);

  const missing = HOME_NAMES.filter(([w]) => hidden.includes(w));
  return (
    <div role="toolbar" aria-label="Arrange Home" className="bg-surface border-subtle rounded-card shadow-xl fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 border py-2.5 pr-2.5 pl-5">
      <p className="text-secondary text-sm whitespace-nowrap">Select × to hide</p>
      <div ref={menu} className="relative">
        <Button onClick={() => setAdding(!adding)} disabled={missing.length === 0} aria-expanded={adding} aria-haspopup="menu">
          <Plus size={16} className="mr-1.5" />
          Add widget
        </Button>
        {adding && (
          <div role="menu" className="bg-raised border-subtle rounded-card shadow-xl absolute bottom-full left-0 mb-2 flex min-w-44 flex-col border p-1">
            {missing.map(([w, name]) => (
              <button
                key={w}
                type="button"
                role="menuitem"
                onClick={() => {
                  setWidget(w, true);
                  setAdding(false);
                }}
                className="rounded-control text-primary hover:bg-inset cursor-pointer px-3 py-2 text-left text-sm"
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
      <Button look="primary" onClick={done}>
        Done
      </Button>
    </div>
  );
}
