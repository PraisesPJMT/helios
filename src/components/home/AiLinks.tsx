import { aiList, aiOptions } from '@/lib/lists';
import { SiteIcon } from '../ui/SiteIcon';

export const TILE = 'bg-surface border-subtle rounded-tile hover:border-strong grid size-11 shrink-0 place-items-center border';

/** Where a link opens, for the "Open in a new tab" options. */
export const linkTarget = (newTab: boolean) => (newTab ? { target: '_blank', rel: 'noopener' } : {});

export function AiLinks() {
  const { onHome, names, newTab } = aiOptions.use();
  const { items = [] } = aiList.use();
  if (!onHome || items.length === 0) return null;
  return (
    <nav aria-label="AI links" className="absolute top-7 left-8 max-w-[45%]">
      <ul className="flex flex-wrap gap-1.5">
        {items.map(({ id, name, url }) => (
          <li key={id} className="group relative">
            <a href={url} aria-label={name} {...linkTarget(newTab)} className={TILE}>
              <SiteIcon url={url} />
            </a>
            {names && (
              <span
                aria-hidden
                className="bg-raised border-subtle text-secondary rounded-chip pointer-events-none absolute top-full left-1/2 z-10 mt-1.5 hidden -translate-x-1/2 border px-2 py-0.5 text-xs/[1.4] font-medium whitespace-nowrap group-focus-within:block group-hover:block"
              >
                {name}
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
