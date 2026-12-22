import { useEffect, useState } from 'react';
import { onAnnounce } from '@/lib/drag';

/** Reads out moves made with the keyboard or by dragging, for screen readers. */
export function Announcer() {
  const [text, setText] = useState('');
  useEffect(
    () =>
      onAnnounce((said) => {
        // The same words twice in a row are still read again.
        setText('');
        requestAnimationFrame(() => setText(said));
      }),
    [],
  );
  return (
    <div role="status" aria-live="polite" className="sr-only">
      {text}
    </div>
  );
}
