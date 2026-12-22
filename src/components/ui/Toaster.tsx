import { useEffect, useState } from 'react';
import { hideToast, useToast } from '@/lib/toast';

const SHOWN_FOR = 8000;

/** The one toast on screen. It waits while the pointer or the keyboard is on it. */
export function Toaster() {
  const toast = useToast();
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(hideToast, SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [toast, held]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
      {toast && (
        <div
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          className="bg-primary text-canvas rounded-card animate-rise pointer-events-auto flex items-center gap-[18px] px-[18px] py-3 text-sm/[1.4] font-medium shadow-lg"
        >
          {toast.message}
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                setHeld(false);
                hideToast();
                toast.action?.run();
              }}
              className="border-canvas rounded-chip focus-visible:outline-canvas -outline-offset-4 cursor-pointer border px-3 py-1.5"
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
