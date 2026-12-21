import { useState } from 'react';
import { add, replace } from '@/lib/list';
import { type AiLink, aiList, KNOWN_AI_LINKS, newId, notAdded } from '@/lib/lists';
import { nameFromUrl, toUrl } from '@/lib/links';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SiteIcon } from '../ui/SiteIcon';

interface Props {
  /** Leave out to add a new one. */
  item?: AiLink;
  items: AiLink[];
  onRemove?: () => void;
  onClose: () => void;
}

export function AiLinkDialog({ item, items, onRemove, onClose }: Props) {
  // Undefined until someone types a name, so it keeps following the address.
  const [typedName, setTypedName] = useState(item?.name);
  const [address, setAddress] = useState(item?.url ?? '');
  const [error, setError] = useState<string | null>(null);

  const url = toUrl(address);
  const name = typedName ?? (url ? nameFromUrl(url) : '');

  const save = () => {
    if (!url) {
      setError('This is not a web address. Try chat.mistral.ai');
      return false;
    }
    const saved: AiLink = { id: item?.id ?? newId(), name: name.trim() || nameFromUrl(url), url };
    aiList.update((all) => (item ? replace(all, saved) : add(all, saved)));
  };

  return (
    <Dialog
      title={item ? 'Edit AI link' : 'Add an AI link'}
      detail={item ? undefined : 'Pick a known assistant or paste any address.'}
      action={item ? 'Save changes' : `Add ${name.trim() || 'AI link'}`}
      width={520}
      remove={onRemove && { label: 'Remove link', onRemove }}
      onSave={save}
      onClose={onClose}
    >
      {!item && (
        <div className="grid auto-cols-fr grid-flow-col gap-2.5 empty:hidden">
          {notAdded(KNOWN_AI_LINKS, items).slice(0, 3).map((known) => (
            <button
              key={known.id}
              type="button"
              aria-pressed={address === known.url}
              onClick={() => {
                setTypedName(known.name);
                setAddress(known.url);
                setError(null);
              }}
              className={`rounded-control flex cursor-pointer flex-col items-center gap-2 border px-2.5 py-4 text-sm/[1.4] font-medium ${
                address === known.url ? 'bg-accent-soft border-accent' : 'bg-surface border-strong'
              }`}
            >
              <SiteIcon url={known.url} size={24} />
              {known.name}
            </button>
          ))}
        </div>
      )}
      <Field label="Name" value={name} onChange={setTypedName} />
      <Field
        label="Address"
        help="A local model works too, such as http://localhost:11434"
        error={error}
        value={address}
        inputMode="url"
        autoFocus
        onChange={(value) => {
          setAddress(value);
          setError(null);
        }}
      />
    </Dialog>
  );
}
