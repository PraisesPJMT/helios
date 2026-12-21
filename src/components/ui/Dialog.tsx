import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from './controls';

interface Props {
  title: string;
  detail: string;
  action: string;
  width: number;
  icon?: ReactNode;
  children: ReactNode;
  /** Return false to keep the dialog open. */
  onSave: () => boolean | void;
  onClose: () => void;
}

/** Mount it to open it. Escape, Cancel and saving all close it and put focus back where it was. */
export function Dialog({ title, detail, action, width, icon, children, onSave, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => ref.current?.showModal(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      style={{ width }}
      className="bg-raised text-primary border-strong rounded-card backdrop:bg-inset/80 m-auto max-w-[calc(100vw-32px)] border p-7 shadow-xl"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (onSave() !== false) ref.current?.close();
        }}
      >
        {icon}
        <h2 id={titleId} className="font-display text-[28px]/[1.2] font-medium tracking-[-0.01em]">
          {title}
        </h2>
        <p className="text-secondary text-[15px]/[1.45]">{detail}</p>
        {children}
        <div className="flex gap-2.5 pt-2">
          <Button look="primary" type="submit">{action}</Button>
          <Button look="ghost" onClick={() => ref.current?.close()}>Cancel</Button>
        </div>
      </form>
    </dialog>
  );
}
