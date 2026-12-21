import { type ReactNode, useLayoutEffect, useRef } from 'react';

interface Props {
  /** Must give the box a size. */
  className: string;
  /** Which edge the content sits on once scaled. */
  align?: 'center' | 'bottom';
  children: ReactNode;
}

/** Shrinks its content to fit the box, never enlarging it. */
export function Fit({ className, align = 'center', children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const b = box.current!;
    const c = content.current!;
    const fit = () => {
      const scale = Math.min(1, b.clientWidth / c.offsetWidth, b.clientHeight / c.offsetHeight);
      c.style.scale = String(scale);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(b);
    observer.observe(c);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className={`relative ${className}`}>
      <div
        ref={content}
        className={`absolute left-1/2 w-max -translate-x-1/2 ${
          align === 'bottom' ? 'bottom-0 origin-bottom' : 'top-1/2 origin-center -translate-y-1/2'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
