import { useState } from 'react';
import { add, replace } from '@/lib/list';
import { type Engine, engineList, KNOWN_ENGINES, newId, notAdded } from '@/lib/lists';
import { fillUrl, toUrl } from '@/lib/links';
import { codeProblem } from '@/lib/search';
import { Button, Chip } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

interface Props {
  /** Leave out to add a new one. */
  item?: Engine;
  items: Engine[];
  onRemove?: () => void;
  onClose: () => void;
}

export function EngineDialog({ item, items, onRemove, onClose }: Props) {
  const [name, setName] = useState(item?.name ?? '');
  const [address, setAddress] = useState(item?.url ?? '');
  const [code, setCode] = useState(item?.code ?? '');
  const [tried, setTried] = useState(false);

  const url = toUrl(address);
  const errors = {
    name: name.trim() ? null : 'Give it a name, such as Brave.',
    address: !url
      ? 'This is not a web address. Try https://search.brave.com/search?q=%s'
      : !url.includes('%s')
        ? 'The address needs %s where the search words go.'
        : null,
    code: codeProblem(code.trim(), items.filter((e) => e.id !== item?.id)),
  };

  const save = () => {
    setTried(true);
    if (!url || errors.name || errors.address || errors.code) return false;
    const saved: Engine = { id: item?.id ?? newId(), name: name.trim(), url, code: code.trim() };
    engineList.update((all) => (item ? replace(all, saved) : add(all, saved)));
  };
  const test = () => {
    setTried(true);
    if (url && !errors.address) open(fillUrl(url, 'hello world'), '_blank', 'noopener');
  };

  return (
    <Dialog
      title={item ? 'Edit search engine' : 'Add a search engine'}
      action={item ? 'Save changes' : `Add ${name.trim() || 'engine'}`}
      width={520}
      extra={!item && <Button look="ghost" onClick={test}>Test it</Button>}
      remove={onRemove && { label: 'Remove engine', onRemove }}
      onSave={save}
      onClose={onClose}
    >
      <Field label="Name" error={tried ? errors.name : null} value={name} onChange={setName} autoFocus />
      <Field
        label="Search address"
        help="Put %s where the search words go"
        error={tried ? errors.address : null}
        value={address}
        inputMode="url"
        onChange={setAddress}
      />
      <Field
        label="Short code"
        help={`Type “${code.trim() || 'b'}” and a space to use it`}
        error={tried ? errors.code : null}
        value={code}
        onChange={setCode}
      />
      {!item && (
        <div className="flex flex-col gap-2">
          <h3 className="text-base/[1.35] font-semibold">Or pick one</h3>
          <div className="flex flex-wrap gap-2">
            {notAdded(KNOWN_ENGINES, items).slice(0, 4).map((known) => (
              <Chip
                key={known.id}
                selected={address === known.url}
                onClick={() => {
                  setName(known.name);
                  setAddress(known.url);
                  setCode(known.code);
                }}
              >
                {known.name}
              </Chip>
            ))}
          </div>
        </div>
      )}
    </Dialog>
  );
}
