import { useEffect, useId, useState } from 'react';
import { normalHex } from '@/lib/colours';

interface Props {
  label: string;
  /** "#rrggbb". */
  value: string;
  onChange: (hex: string) => void;
  detail: string;
}

/**
 * A colour, picked from the browser's own picker or typed as a hex code. What is typed is only kept
 * once it is a whole colour, so the page never shows half of one.
 */
export function ColourField({ label, value, onChange, detail }: Props) {
  const id = useId();
  const [text, setText] = useState(value);
  // Only a colour from elsewhere (the picker, or another tab) replaces what is being typed.
  useEffect(() => setText((now) => (normalHex(now) === value ? now : value)), [value]);
  const typed = normalHex(text);
  const wrong = text.trim() !== '' && !typed;
  return (
    <div className="animate-fade-in flex max-w-[460px] flex-col gap-1.5">
      <label htmlFor={id} className="text-sm/[1.4] font-medium">
        {label}
      </label>
      <div className="flex items-center gap-2.5">
        <input
          type="color"
          aria-label={`${label}, picker`}
          value={normalHex(value) ?? '#000000'}
          onChange={(e) => onChange(e.target.value)}
          className="border-strong rounded-control h-control w-12 shrink-0 cursor-pointer border bg-transparent p-1"
        />
        <input
          id={id}
          spellCheck={false}
          autoComplete="off"
          inputMode="text"
          maxLength={7}
          placeholder="#1f2430"
          aria-invalid={wrong}
          aria-describedby={`${id}-help`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            // "#2a1" is a colour too, but most likely the start of "#2a1f3d": three digits wait for the field to be left.
            const hex = normalHex(e.target.value);
            if (hex && e.target.value.replace('#', '').trim().length === 6) onChange(hex);
          }}
          onBlur={() => {
            if (!typed) return;
            setText(typed);
            if (typed !== value) onChange(typed);
          }}
          className={`bg-surface rounded-control h-control placeholder:text-tertiary w-36 border px-3.5 font-mono text-[15px] uppercase outline-none focus:inset-ring ${
            wrong ? 'border-danger inset-ring-danger inset-ring' : 'border-strong focus:border-accent focus:inset-ring-accent'
          }`}
        />
      </div>
      <p id={`${id}-help`} role={wrong ? 'alert' : undefined} className={`text-[13px]/[1.4] font-medium ${wrong ? 'text-danger' : 'text-tertiary'}`}>
        {wrong ? 'That is not a colour Helios can read. Nothing has changed. Type # and six digits or letters from a to f, like #1f2430.' : detail}
      </p>
    </div>
  );
}
