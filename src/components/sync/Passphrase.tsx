import { LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { services } from '@/lib/services';
import type { Sync } from '@/lib/sync';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { IconTile } from './parts';

const icon = <IconTile><LockKeyhole size={22} /></IconTile>;
const FAILED = 'It could not be reached, or something else was saving. Nothing changed. Try again.';

/** Encryption is the same everywhere: every connected service follows. */
const connected = () => services.filter((s) => s.info.get().place);
const encryptAll = async (passphrase?: string) => {
  for (const s of connected()) if (passphrase !== undefined || s.info.get().encrypted) await s.setEncryption(passphrase);
};
const SHORTEST = 10;

/** Asks for the passphrase that was chosen on another computer. */
export function UnlockDialog({ sync, onClose }: { sync: Sync; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Enter your passphrase"
      detail={`The files in ${sync.name} are encrypted. Use the passphrase you chose on your other computer.`}
      icon={icon}
      width={480}
      action={busy ? 'Checking' : 'Unlock and sync'}
      busy={busy || !typed}
      onSave={async () => {
        setBusy(true);
        const right = await sync.unlock(typed).catch(() => undefined);
        setBusy(false);
        if (!right) setError(right === false ? 'That is not the passphrase. Nothing changed. Check it and try again.' : FAILED);
        return right === true;
      }}
      onClose={onClose}
    >
      <Field label="Passphrase" type="password" value={typed} onChange={setTyped} error={error} autoFocus />
    </Dialog>
  );
}

export function EncryptDialog({ onClose }: { onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<{ typed?: string; again?: string; all?: string }>({});
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Encrypt before upload"
      detail={`${connected().map((s) => s.name).join(' and ')} then only ${connected().length > 1 ? 'see' : 'sees'} scrambled files, without names. You need the passphrase on every computer that syncs.`}
      icon={icon}
      width={480}
      action={busy ? 'Encrypting' : 'Encrypt'}
      busy={busy}
      onSave={async () => {
        const found = typed.length < SHORTEST ? { typed: `Use at least ${SHORTEST} characters. A few words work well.` } : typed !== again ? { again: 'The two are not the same.' } : {};
        setErrors(found);
        if (Object.keys(found).length > 0) return false;
        setBusy(true);
        const done = await encryptAll(typed).then(() => true, () => false);
        setBusy(false);
        if (!done) setErrors({ all: FAILED });
        return done;
      }}
      onClose={onClose}
    >
      <Field label="Passphrase" type="password" autoComplete="new-password" value={typed} onChange={setTyped} error={errors.typed} autoFocus />
      <Field label="Once more" type="password" autoComplete="new-password" value={again} onChange={setAgain} error={errors.again} />
      <p className="text-secondary text-sm/[1.45]">
        Write it down. Nobody can bring it back, not even Helios. What is on this computer stays readable, and so do the older versions already saved there.
      </p>
      {errors.all && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{errors.all}</p>}
    </Dialog>
  );
}

export function StopEncryptingDialog({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Stop encrypting"
      detail="Helios writes every file again as plain Markdown and JSON. Anyone who can open the repository can then read them."
      icon={icon}
      width={480}
      action={busy ? 'Writing the files' : 'Stop encrypting'}
      busy={busy}
      onSave={async () => {
        setBusy(true);
        const done = await encryptAll().then(() => true, () => false);
        setBusy(false);
        if (!done) setError(FAILED);
        return done;
      }}
      onClose={onClose}
    >
      {error && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{error}</p>}
    </Dialog>
  );
}
