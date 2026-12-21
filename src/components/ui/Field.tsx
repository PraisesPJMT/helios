import { type InputHTMLAttributes, useId } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  label: string;
  help?: string;
  /** Takes the place of the help text. */
  error?: string | null;
  value: string;
  onChange: (value: string) => void;
};

/** The look of every text box. */
export const inputClass = (error: boolean) =>
  `bg-surface rounded-control h-control placeholder:text-tertiary border px-3.5 text-[15px] outline-none focus:inset-ring ${
    error ? 'border-danger inset-ring-danger inset-ring' : 'border-strong focus:border-accent focus:inset-ring-accent'
  }`;

export function Field({ label, help, error, onChange, ...input }: Props) {
  const id = useId();
  const note = error || help;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm/[1.4] font-medium">{label}</label>
      <input
        autoComplete="off"
        spellCheck={false}
        {...input}
        id={id}
        aria-invalid={!!error}
        aria-describedby={note ? `${id}-note` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass(!!error)}
      />
      {note && (
        <p id={`${id}-note`} role={error ? 'alert' : undefined} className={`text-[13px]/[1.4] font-medium ${error ? 'text-danger' : 'text-tertiary'}`}>
          {note}
        </p>
      )}
    </div>
  );
}
