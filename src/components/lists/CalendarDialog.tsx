import { Calendar as CalendarIcon, CalendarPlus, CircleCheck, Globe, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { type Calendar, calendarList } from '@/lib/calendar';
import { allowSite, readFeed, saveFeed, toFeedUrl } from '@/lib/feeds';
import { add, replace } from '@/lib/list';
import { newId } from '@/lib/lists';
import { nameFromUrl } from '@/lib/links';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

interface Props {
  /** Leave out to add a new one. */
  item?: Calendar;
  onRemove?: () => void;
  onClose: () => void;
}

const KINDS: { kind: Calendar['kind'] | 'google'; title: string; detail: string; icon: LucideIcon }[] = [
  { kind: 'google', title: 'Google Calendar', detail: 'Sign-in is not built yet. Use its secret .ics address for now.', icon: CalendarIcon },
  { kind: 'ics', title: 'Calendar address', detail: 'Any link ending in .ics', icon: Globe },
  { kind: 'helios', title: 'Helios calendar', detail: 'Kept on this computer, no account', icon: CalendarPlus },
];

export function CalendarDialog({ item, onRemove, onClose }: Props) {
  const [kind, setKind] = useState<Calendar['kind']>(item?.kind ?? 'ics');
  const [name, setName] = useState(item?.name ?? '');
  const [address, setAddress] = useState(item?.url ?? '');
  const [errors, setErrors] = useState<{ name?: string; address?: string }>({});
  const [reading, setReading] = useState(false);
  const action = item ? 'Save changes' : 'Add calendar';

  const save = async () => {
    const id = item?.id ?? newId();
    const put = (calendar: Calendar) => calendarList.update((all) => (item ? replace(all, calendar) : add(all, calendar)));
    const shown = item?.shown ?? true;

    if (kind === 'helios') {
      if (!name.trim()) {
        setErrors({ name: 'Give it a name, such as Work.' });
        return false;
      }
      put({ id, kind, shown, name: name.trim() });
      return;
    }

    const url = toFeedUrl(address);
    if (!url) {
      setErrors({ address: 'This is not a web address. Try calendars.example.com/ng.ics' });
      return false;
    }
    if (url === item?.url) {
      put({ ...item, name: name.trim() || item.name });
      return;
    }
    const unchanged = item ? 'Nothing has changed.' : 'Nothing was added.';
    if (!(await allowSite(url).catch(() => false))) {
      setErrors({ address: `The browser did not let Helios read this site. ${unchanged} Press ${action} to be asked again.` });
      return false;
    }
    setReading(true);
    try {
      const { feed, name: found } = await readFeed(id, url);
      put({ id, kind, shown, url, name: name.trim() || found || nameFromUrl(url) });
      saveFeed(feed);
    } catch {
      setErrors({ address: `No calendar was found at this address. ${unchanged} Check the link, then press ${action}.` });
      return false;
    } finally {
      setReading(false);
    }
  };

  return (
    <Dialog
      title={item ? 'Edit calendar' : 'Add a calendar'}
      action={reading ? 'Reading…' : action}
      width={item ? 520 : 500}
      busy={reading}
      remove={onRemove && { label: 'Remove calendar', onRemove }}
      onSave={save}
      onClose={onClose}
    >
      {!item && (
        <div role="group" aria-label="Kind of calendar" className="flex flex-col gap-2.5">
          {KINDS.map(({ kind: option, title, detail, icon: Icon }) => {
            const selected = option === kind;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                disabled={option === 'google'}
                onClick={() => {
                  if (option === 'google') return;
                  setKind(option);
                  setErrors({});
                }}
                className={`rounded-control flex cursor-pointer items-center gap-3.5 border px-4 py-3.5 text-left font-medium disabled:cursor-default disabled:opacity-50 ${
                  selected ? 'bg-accent-soft border-accent' : 'bg-surface border-strong'
                }`}
              >
                <Icon size={22} className={`shrink-0 ${selected ? 'text-accent' : 'text-secondary'}`} />
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className="text-sm/[1.4]">{title}</span>
                  <span className="text-secondary text-[13px]/[1.4]">{detail}</span>
                </span>
                {selected && <CircleCheck size={20} className="text-accent shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
      {kind === 'ics' && (
        <Field
          key="address"
          label="Calendar address"
          help={item ? 'Any link ending in .ics' : 'Helios asks the browser to read only this site.'}
          error={errors.address}
          value={address}
          inputMode="url"
          autoFocus={!item}
          onChange={(value) => {
            setAddress(value);
            setErrors({});
          }}
        />
      )}
      <Field
        label="Name"
        help={kind === 'ics' && !item ? 'Leave empty to use the calendar’s own name' : undefined}
        error={errors.name}
        value={name}
        onChange={(value) => {
          setName(value);
          setErrors({});
        }}
      />
    </Dialog>
  );
}
