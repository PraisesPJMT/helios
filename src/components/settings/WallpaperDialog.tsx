import { Upload } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { useFileDrop } from '@/lib/drag';
import { BUILT_IN, canUseDaily, freshDaily, saveUpload, useUpload, type WallpaperKind, wallpaperStore } from '@/lib/wallpaper';
import { Dialog } from '../ui/Dialog';
import { SettingRow, Toggle } from '../ui/controls';

const ACTION: Record<WallpaperKind, string> = {
  none: 'Use no wallpaper',
  ridgeline: `Use ${BUILT_IN.ridgeline.name}`,
  upload: 'Use your image',
  daily: 'Use a new picture every day',
};

/** Picks the wallpaper. Nothing changes until the main button is pressed, except that an uploaded picture is kept. */
export function WallpaperDialog({ onClose }: { onClose: () => void }) {
  const saved = wallpaperStore.get();
  const [draft, setDraft] = useState(saved);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const upload = useUpload();
  const set = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch });
  const daily = canUseDaily();
  // A picture dropped on the dialog is uploaded, as if it had been chosen.
  const drop = useFileDrop((files) => void chosen(files[0]), (f) => f.type.startsWith('image/'), (mime) => mime.startsWith('image/') || mime === '');

  const chosen = async (picked: File | undefined) => {
    if (!picked) return;
    setProblem('');
    setBusy(true);
    try {
      await saveUpload(picked);
      set({ kind: 'upload' });
    } catch {
      setProblem('That file is not a picture Helios can show. Your wallpaper has not changed. Choose a JPEG, PNG or WebP image.');
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  };

  return (
    <Dialog
      title="Wallpaper"
      detail="Panels turn to glass so text stays readable."
      action={ACTION[draft.kind]}
      width={720}
      busy={busy}
      onSave={() => {
        wallpaperStore.set(draft);
        if (draft.kind === 'daily') void freshDaily();
      }}
      onClose={onClose}
    >
      <div {...drop.props} className={`rounded-card grid grid-cols-3 gap-3.5 transition-shadow ${drop.over ? 'ring-accent ring-2 ring-offset-4 ring-offset-raised' : ''}`}>
        <Tile name="No wallpaper" selected={draft.kind === 'none'} onClick={() => set({ kind: 'none' })}>
          <span className="bg-canvas size-full" />
        </Tile>
        <Tile name={BUILT_IN.ridgeline.name} selected={draft.kind === 'ridgeline'} onClick={() => set({ kind: 'ridgeline' })}>
          <img src={BUILT_IN.ridgeline.url} alt="" className="size-full object-cover" />
        </Tile>
        <Tile
          name={upload ? 'Your image' : drop.over ? 'Drop to upload' : 'Upload an image'}
          selected={draft.kind === 'upload'}
          // A second press on the chosen picture picks another.
          onClick={() => (upload && draft.kind !== 'upload' ? set({ kind: 'upload' }) : file.current?.click())}
        >
          {upload ? (
            <img src={upload} alt="" className="size-full object-cover" />
          ) : (
            <span className="bg-canvas text-secondary grid size-full place-items-center">
              <Upload size={24} />
            </span>
          )}
        </Tile>
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void chosen(e.target.files?.[0])} />
      {problem && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{problem}</p>}
      {daily ? (
        <SettingRow
          title="New picture every day"
          detail="From Unsplash, landscapes only"
          checked={draft.kind === 'daily'}
          onChange={(on) => set({ kind: on ? 'daily' : saved.kind === 'daily' ? 'ridgeline' : saved.kind })}
        />
      ) : (
        <div className="py-row flex items-center gap-md opacity-60">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5 font-medium">
            <span className="text-sm/[1.4]">New picture every day</span>
            <span className="text-tertiary text-[13px]/[1.4]">From Unsplash. This copy of Helios has no Unsplash key, so it is off.</span>
          </span>
          <Toggle label="New picture every day" checked={false} onChange={() => undefined} disabled />
        </div>
      )}
      <SettingRow title="Dim at night" detail="Darkens the picture after sunset" checked={draft.dim} onChange={(dim) => set({ dim })} />
      <SettingRow title="Blur" detail="Softens busy pictures" checked={draft.blur} onChange={(blur) => set({ blur })} />
    </Dialog>
  );
}

function Tile({ name, selected, onClick, children }: { name: string; selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="flex min-w-0 cursor-pointer flex-col gap-2 text-left">
      <span
        className={`rounded-control relative flex h-[132px] w-full overflow-hidden after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] ${
          selected ? 'after:border-primary after:border-[2.5px]' : 'after:border-strong after:border'
        }`}
      >
        {children}
      </span>
      <span className={`truncate text-sm/[1.4] font-medium ${selected ? 'text-primary font-semibold' : ''}`}>{name}</span>
    </button>
  );
}
