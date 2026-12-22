import { CircleAlert, CircleCheck, Keyboard } from 'lucide-react';
import { type KeyboardEvent, useState } from 'react';
import { isMac, keysOf, keysProblem, keysText, SHORTCUTS, type ShortcutId, shortcutStore, stepOf } from '@/lib/shortcuts';
import { showToast } from '@/lib/toast';
import { ShortcutList } from '../shortcuts/ShortcutList';
import { Button } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { SettingsPage } from './SettingsShell';

export function ShortcutsPage() {
  const changed = shortcutStore.use();
  const [changing, setChanging] = useState<ShortcutId | null>(null);
  return (
    <SettingsPage
      title="Shortcuts"
      action={
        <Button
          disabled={!Object.values(changed).some((v) => v !== undefined)}
          onClick={() => {
            const before = changed;
            shortcutStore.set(Object.fromEntries(Object.keys(before).map((k) => [k, undefined])));
            showToast('Shortcuts are back to how they started', () => shortcutStore.set(before));
          }}
        >
          Reset all
        </Button>
      }
    >
      <ShortcutList onChoose={setChanging} />
      <p className="text-secondary text-sm/[1.4]">
        {isMac() ? 'On Windows and Linux, ⌘ is Ctrl.' : 'On a Mac, Ctrl is ⌘.'} Select a shortcut to change it. Letters on their own do nothing while you type.
      </p>
      {changing && <ChangeShortcut id={changing} onClose={() => setChanging(null)} />}
    </SettingsPage>
  );
}

/** Two keys in a row, such as G then H, count as one shortcut if pressed within this. */
const NEXT_WITHIN = 1200;

function ChangeShortcut({ id, onClose }: { id: ShortcutId; onClose: () => void }) {
  const changed = shortcutStore.use();
  const [keys, setKeys] = useState(keysOf(id, changed));
  const [last, setLast] = useState(0);
  const problem = keysProblem(id, keys, changed);
  const { name } = SHORTCUTS[id];

  const onKeyDown = (e: KeyboardEvent) => {
    // Tab moves on and Escape closes, as anywhere else.
    if (e.key === 'Tab' || e.key === 'Escape') return;
    const step = stepOf(e.nativeEvent);
    if (!step) return;
    e.preventDefault();
    const now = Date.now();
    // A letter alone may be followed by a second one, as in "G H".
    const follows = now - last < NEXT_WITHIN && keys !== '' && !/[ +]/.test(keys) && !step.includes('+');
    setKeys(follows ? `${keys} ${step}` : step);
    setLast(now);
  };

  return (
    <Dialog
      title="Press the new keys"
      detail={`For “${name}”.`}
      icon={<span className="bg-inset rounded-tile grid size-12 place-items-center"><Keyboard size={24} /></span>}
      action="Save"
      width={460}
      busy={!!problem}
      extra={<Button look="ghost" onClick={() => setKeys('')}>Clear</Button>}
      onSave={() => {
        const value = keys === SHORTCUTS[id].keys ? undefined : keys;
        shortcutStore.set({ [id]: value });
      }}
      onClose={onClose}
    >
      <div
        tabIndex={0}
        role="textbox"
        aria-label={`Keys for ${name}`}
        aria-describedby="shortcut-note"
        onKeyDown={onKeyDown}
        className={`bg-inset rounded-control grid min-h-[88px] cursor-text place-items-center border-2 px-4 outline-none ${problem ? 'border-danger' : 'border-accent'}`}
      >
        <span className="font-display text-[40px]/[1.1] font-medium tracking-[-0.02em]">{keys ? keysText(keys) : <span className="text-tertiary text-xl">Off</span>}</span>
      </div>
      <p id="shortcut-note" role={problem ? 'alert' : undefined} className={`flex items-center gap-2.5 text-[13px]/[1.4] font-medium ${problem ? 'text-danger' : 'text-secondary'}`}>
        {problem ? <CircleAlert size={18} className="shrink-0" /> : <CircleCheck size={18} className="text-success shrink-0" />}
        {problem ?? (keys ? 'Not used by anything else' : 'This shortcut will be off')}
      </p>
    </Dialog>
  );
}
