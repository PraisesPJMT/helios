import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from './controls';

interface Props {
  title: string;
  detail?: string;
  action: string;
  /** What the button that closes it says. False leaves it out, when the action itself only closes. */
  cancel?: string | false;
  width: number;
  icon?: ReactNode;
  children: ReactNode;
  /** Another button, between the action and Cancel. */
  extra?: ReactNode;
  /** A button that closes the dialog and removes what is being edited. */
  remove?: { label: string; onRemove: () => void };
  /** Work is under way, so the action cannot be pressed twice. */
  busy?: boolean;
  /** Return false, now or later, to keep the dialog open. */
  onSave: () => boolean | void | Promise<boolean | void>;
  onClose: () => void;
}

/** Mount it to open it. Escape, Cancel and saving all close it and put focus back where it was. */
export function Dialog({ title, detail, action, cancel = 'Cancel', width, icon, children, extra, remove, busy, onSave, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => ref.current?.showModal(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      style={{ width }}
      className="bg-raised text-primary border-strong rounded-card backdrop:bg-inset/80 animate-settle m-auto max-w-[calc(100vw-32px)] border p-7 shadow-xl"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!busy && (await onSave()) !== false) ref.current?.close();
        }}
      >
        {icon}
        <h2 id={titleId} className="font-display text-[28px]/[1.2] font-medium tracking-[-0.01em]">
          {title}
        </h2>
        {detail && <p className="text-secondary text-[15px]/[1.45]">{detail}</p>}
        {children}
        <div className="flex flex-wrap gap-2.5 pt-2">
          <Button look="primary" type="submit" disabled={busy}>{action}</Button>
          {extra}
          {cancel && <Button look="ghost" onClick={() => ref.current?.close()}>{cancel}</Button>}
          {remove && (
            <Button
              look="ghost"
              onClick={() => {
                ref.current?.close();
                remove.onRemove();
              }}
            >
              {remove.label}
            </Button>
          )}
        </div>
      </form>
    </dialog>
  );
}
