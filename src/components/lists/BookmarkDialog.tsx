import { type ChangeEvent, useEffect, useState } from 'react';
import { add, replace } from '@/lib/list';
import { type Bookmark, bookmarkList, newId } from '@/lib/lists';
import { nameFromUrl, siteOf, toUrl } from '@/lib/links';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SiteIcon } from '../ui/SiteIcon';

interface Props {
  /** Leave out to add a new one. */
  item?: Bookmark;
  onRemove?: () => void;
  onClose: () => void;
}

export function BookmarkDialog({ item, onRemove, onClose }: Props) {
  const [address, setAddress] = useState(item?.url ?? '');
  // Undefined until someone types a name, so it keeps following the address.
  const [typedName, setTypedName] = useState(item?.name);
  const [icon, setIcon] = useState(item?.icon);
  const [error, setError] = useState<string | null>(null);
  const [iconError, setIconError] = useState('');

  const url = toUrl(address);
  const name = typedName ?? (url ? nameFromUrl(url) : '');
  const iconUrl = useSettledUrl(url);

  const save = () => {
    if (!url) {
      setError('This is not a web address. Try linear.app');
      return false;
    }
    const saved: Bookmark = { id: item?.id ?? newId(), name: name.trim() || nameFromUrl(url), url, ...(icon && { icon }) };
    bookmarkList.update((all) => (item ? replace(all, saved) : add(all, saved)));
  };

  const pickIcon = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setIcon(await shrink(file));
      setIconError('');
    } catch {
      setIconError('That file is not a picture Helios can read. The icon has not changed. Try a PNG or an SVG.');
    }
  };

  return (
    <Dialog
      title={item ? 'Edit bookmark' : 'Add bookmark'}
      action={item ? 'Save changes' : 'Add bookmark'}
      width={500}
      remove={onRemove && { label: 'Remove bookmark', onRemove }}
      onSave={save}
      onClose={onClose}
    >
      <Field
        label="Address"
        help="Paste a link or type a site"
        error={error}
        value={address}
        inputMode="url"
        autoFocus
        onChange={(value) => {
          setAddress(value);
          setError(null);
        }}
      />
      <Field label="Name" help="Filled in from the address. Change it if you like." value={name} onChange={setTypedName} />
      <div className="flex items-center gap-3.5">
        <label className="focus-within:outline-accent rounded-tile flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 focus-within:outline-2">
          <span className="bg-inset rounded-tile grid size-[52px] shrink-0 place-items-center">
            <SiteIcon url={iconUrl} icon={icon} size={26} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5 font-medium">
            <span className="text-sm/[1.4]">Icon</span>
            <span className="text-tertiary text-[13px]/[1.4]">
              {icon ? 'Your own picture. Select to change it.' : 'From the website. Select to upload your own.'}
            </span>
          </span>
          <input type="file" accept="image/*" aria-label="Upload your own icon" className="sr-only" onChange={pickIcon} />
        </label>
        {icon && (
          <button type="button" onClick={() => setIcon(undefined)} className="text-secondary hover:text-primary cursor-pointer text-sm font-medium">
            Use the website’s
          </button>
        )}
      </div>
      {iconError && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{iconError}</p>}
    </Dialog>
  );
}

/** Waits for a pause in typing before showing an unknown site's icon, so half-typed addresses are never contacted. */
function useSettledUrl(url: string | null): string {
  const [settled, setSettled] = useState(url ?? '');
  const known = url && siteOf(url);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(url ?? ''), 700);
    return () => clearTimeout(timer);
  }, [url]);
  return known ? url : settled === url ? settled : '';
}

/** A small square copy, so the picture can be stored with the bookmark. */
async function shrink(file: File): Promise<string> {
  const src = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const size = 96;
    // Some SVGs have no size of their own.
    const { naturalWidth: w = 0, naturalHeight: h = 0 } = image;
    const scale = size / Math.max(w, h, 1);
    const width = w ? w * scale : size;
    const height = h ? h * scale : size;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d')!.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(src);
  }
}
