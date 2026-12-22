import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

const BUTTON = {
  primary: 'bg-accent text-accent-contrast',
  secondary: 'bg-raised text-primary border border-strong',
  ghost: 'text-secondary hover:text-primary',
};

export const buttonClass = (look: keyof typeof BUTTON) =>
  `h-control rounded-control inline-flex shrink-0 cursor-pointer items-center justify-center px-[18px] text-sm font-medium disabled:cursor-default disabled:opacity-50 ${BUTTON[look]}`;

export function Button({ look = 'secondary', ...props }: ButtonProps & { look?: keyof typeof BUTTON }) {
  return <button type="button" {...props} className={buttonClass(look)} />;
}

/** One option of a single choice. */
export function Chip({ selected, ...props }: ButtonProps & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      {...props}
      className={`rounded-chip cursor-pointer border px-3 py-1.5 text-[13px]/[1.4] font-medium ${
        selected ? 'bg-primary border-primary text-canvas' : 'bg-inset border-transparent text-secondary hover:text-primary hover:border-strong'
      }`}
    />
  );
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="bg-surface border-subtle rounded-card p-card gap-xs flex flex-col border">
      <h2 className="text-base/[1.35] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Give it a label unless it stands inside one. */
export function Toggle({ label, checked, onChange, disabled }: { label?: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <input
      type="checkbox"
      role="switch"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className="bg-strong before:bg-surface checked:bg-accent checked:before:bg-accent-contrast h-6 w-[42px] shrink-0 cursor-pointer appearance-none disabled:cursor-default rounded-full p-[3px] transition-colors before:block before:size-[18px] before:rounded-full before:transition-transform checked:before:translate-x-[18px]"
    />
  );
}

interface SettingRowProps {
  title: string;
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function SettingRow({ title, detail, checked, onChange }: SettingRowProps) {
  return (
    <label className="py-row flex cursor-pointer items-center gap-md">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 font-medium">
        <span className="text-sm/[1.4]">{title}</span>
        <span className="text-tertiary text-[13px]/[1.4]">{detail}</span>
      </span>
      <Toggle checked={checked} onChange={onChange} />
    </label>
  );
}

/** Keys as printed on a key cap, such as "⌘ K" or "esc". */
export function KeyCap({ children }: { children: ReactNode }) {
  return (
    <kbd className="bg-inset border-subtle rounded-chip text-secondary shrink-0 border px-[7px] py-0.5 font-mono text-xs/[1.5] whitespace-nowrap">
      {children}
    </kbd>
  );
}
