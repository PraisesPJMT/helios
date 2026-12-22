import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from 'react';

interface Props {
  /** The box must be given a size, by class or style. */
  className?: string;
  style?: CSSProperties;
  /** The box's width in the design. A smaller box shrinks its content in proportion, even if it would fit, and a larger one grows it. */
  designWidth?: number;
  /** Which edge the content sits on once scaled. */
  align?: 'center' | 'bottom';
  children: ReactNode;
}

/** Shrinks its content to fit the box. Without a design width it never enlarges it. */
export function Fit({ className = '', style, designWidth, align = 'center', children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  // After every render, so new content is never painted at the old size. The observer
  // covers what happens in between: the window resizing and fonts loading.
  useLayoutEffect(() => {
    const b = box.current!;
    const c = content.current!;
    const fit = () => {
      const most = designWidth ? b.clientWidth / designWidth : 1;
      // With a design width, a box larger than the design grows its content too, as a larger clock on Home does.
      c.style.scale = String(Math.min(designWidth ? most : 1, b.clientWidth / c.offsetWidth, b.clientHeight / c.offsetHeight));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(b);
    observer.observe(c);
    return () => observer.disconnect();
  });

  return (
    <div ref={box} style={style} className={`relative ${className}`}>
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
