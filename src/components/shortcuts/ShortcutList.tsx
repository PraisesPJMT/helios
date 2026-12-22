import { keysOf, keysText, SHORTCUT_IDS, SHORTCUTS, type ShortcutId, shortcutStore } from '@/lib/shortcuts';
import { KeyCap } from '../ui/controls';

const GROUPS = { go: 'Go to', do: 'Do' };

/** The two cards of shortcuts. Give `onChoose` to let one be changed. */
export function ShortcutList({ onChoose }: { onChoose?: (id: ShortcutId) => void }) {
  const changed = shortcutStore.use();
  return (
    <div className="grid items-start gap-5 min-[1000px]:grid-cols-2">
      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((group) => (
        <section key={group} aria-label={GROUPS[group]} className="bg-surface border-subtle rounded-card p-card gap-xs flex flex-col border">
          <h2 className="text-base/[1.35] font-semibold">{GROUPS[group]}</h2>
          <ul>
            {SHORTCUT_IDS.filter((id) => SHORTCUTS[id].group === group).map((id) => {
              const keys = keysText(keysOf(id, changed));
              const { name } = SHORTCUTS[id];
              const cap = keys ? <KeyCap>{keys}</KeyCap> : <span className="text-tertiary text-[13px]/[1.4] font-medium">Off</span>;
              return (
                <li key={id} className="flex min-h-[46px] items-center justify-between gap-3">
                  <span className="text-sm/[1.4] font-medium">{name}</span>
                  {onChoose ? (
                    <button type="button" aria-label={`${name}: ${keys || 'off'}. Change`} title="Change" onClick={() => onChoose(id)} className="rounded-chip cursor-pointer hover:opacity-80">
                      {cap}
                    </button>
                  ) : (
                    cap
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
