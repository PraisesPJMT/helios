import { type ClockSettings, type DateFormat, type DateSize, type DigitalFace, formatDateAs } from '@/lib/clock';
import { hourText, pad, timeWords } from '@/lib/time';

const LIGHT = 'font-display font-light tracking-[-0.04em] tabular-nums';

interface FaceProps {
  hour: string;
  minute: string;
  /** Undefined when seconds are turned off. */
  second?: string;
  words: [string, string];
  period?: string;
}

function Suffix({ children }: { children?: string }) {
  return children ? <span className="text-secondary font-display text-[28px]/none font-medium tracking-normal">{children}</span> : null;
}

/** Seconds beside the minutes, smaller and in the accent colour, as Mono shows them. */
function Seconds({ children, className = 'text-[48px]/none' }: { children?: string; className?: string }) {
  return children ? <span className={`text-accent ${className}`}>{children}</span> : null;
}

function Classic({ hour, minute, second, period }: FaceProps) {
  return (
    <div className={`${LIGHT} flex items-baseline gap-3 text-[148px]/none`}>
      {hour}:{minute}
      <Seconds>{second}</Seconds>
      <Suffix>{period}</Suffix>
    </div>
  );
}

function Stacked({ hour, minute, second, period }: FaceProps) {
  return (
    <div className={`${LIGHT} relative text-center text-[112px]/none`}>
      <div>{hour}</div>
      <div className="text-accent -mt-3.5">{minute}</div>
      {second && <div className="text-secondary absolute top-4 left-full pl-3 text-[40px]/none">{second}</div>}
      <div className="absolute bottom-4 left-full pl-3 text-[28px]/none"><Suffix>{period}</Suffix></div>
    </div>
  );
}

function Mono({ hour, minute, second, period }: FaceProps) {
  return (
    <div className="flex items-baseline gap-3 font-mono text-[118px]/none font-light tracking-[-0.04em]">
      {hour}:{minute}
      {second && <span className="text-accent text-[44px]/none">{second}</span>}
      <Suffix>{period}</Suffix>
    </div>
  );
}

function Flip({ hour, minute, second, period }: FaceProps) {
  const groups = [hour, minute, ...(second ? [second] : [])];
  return (
    <div className="flex items-center gap-2.5">
      {groups.map((group, g) => (
        <div key={g} className="contents">
          {g > 0 && (
            <div className="flex flex-col gap-[18px]">
              <i className="bg-accent size-[9px] rounded-full" />
              <i className="bg-accent size-[9px] rounded-full" />
            </div>
          )}
          {[...group].map((digit, i) => (
            <div
              key={i}
              className={`${LIGHT} bg-surface border-strong rounded-tile relative grid h-[132px] w-[92px] place-items-center overflow-hidden border text-[104px]/none`}
            >
              {digit}
              <i className="bg-canvas absolute inset-x-0 top-[64px] h-0.5" />
            </div>
          ))}
        </div>
      ))}
      <Suffix>{period}</Suffix>
    </div>
  );
}

function Words({ words, second, period }: FaceProps) {
  const n = second === undefined ? undefined : Number(second);
  return (
    <div className="font-display relative text-center text-[84px]/[0.92] font-light tracking-[-0.04em]">
      <div>{words[0]}</div>
      <div className="text-accent">{words[1]}</div>
      {n !== undefined && <div className="text-secondary mt-3 text-[28px]/none tracking-normal tabular-nums">and {n} {n === 1 ? 'second' : 'seconds'}</div>}
      <div className="absolute bottom-3 left-full pl-3 text-[28px]/none"><Suffix>{period}</Suffix></div>
    </div>
  );
}

// Each digit is 7 rows of 5 dots, one bit per dot.
const DOTS = [
  [14, 17, 19, 21, 25, 17, 14],
  [4, 12, 4, 4, 4, 4, 14],
  [14, 17, 1, 2, 4, 8, 31],
  [31, 2, 4, 2, 1, 17, 14],
  [2, 6, 10, 18, 31, 2, 2],
  [31, 16, 30, 1, 1, 17, 14],
  [6, 8, 16, 30, 17, 17, 14],
  [31, 1, 2, 4, 8, 8, 8],
  [14, 17, 17, 14, 17, 17, 14],
  [14, 17, 17, 15, 1, 2, 12],
];
const PITCH = 19;
const DIGIT = 108;
const COLON = 54;

function Dots({ hour, minute, second, period }: FaceProps) {
  let x = 7;
  const dots = [];
  for (const char of [hour, minute, second].filter(Boolean).join(':')) {
    if (char === ':') {
      for (const row of [2, 4]) {
        dots.push(<circle key={`${x}:${row}`} cx={x + 11} cy={7 + row * PITCH} r="7" className="fill-accent" />);
      }
      x += COLON;
      continue;
    }
    DOTS[Number(char)]!.forEach((bits, row) => {
      for (let col = 0; col < 5; col++) {
        const lit = bits & (16 >> col);
        dots.push(
          <circle
            key={`${x}.${row}.${col}`}
            cx={x + col * PITCH}
            cy={7 + row * PITCH}
            r="7"
            className={lit ? 'fill-accent' : 'fill-subtle'}
          />,
        );
      }
    });
    x += DIGIT;
  }
  const width = x - 7 - 18;
  return (
    <div className="flex items-end gap-3">
      <svg width={width} height="130" viewBox={`0 0 ${width} 130`}>{dots}</svg>
      <Suffix>{period}</Suffix>
    </div>
  );
}

const FACES = { classic: Classic, stacked: Stacked, mono: Mono, flip: Flip, words: Words, dots: Dots };
const DATE_GAP = { classic: 'mt-1', stacked: 'mt-1.5', mono: 'mt-3.5', flip: 'mt-[18px]', words: 'mt-3', dots: 'mt-5' };

interface Props {
  face: DigitalFace;
  now: Date;
  settings: ClockSettings;
}

export function DigitalClock({ face, now, settings }: Props) {
  const h = now.getHours();
  const m = now.getMinutes();
  const Face = FACES[face];
  return (
    <div className="flex flex-col items-center whitespace-nowrap" aria-hidden="true">
      <Face
        hour={hourText(h, settings.hour24)}
        minute={pad(m)}
        second={settings.seconds ? pad(now.getSeconds()) : undefined}
        words={timeWords(h, m, settings.hour24)}
        period={settings.hour24 ? undefined : h < 12 ? 'am' : 'pm'}
      />
      {settings.date && <DateLine now={now} format={settings.dateFormat} size={settings.dateSize} className={DATE_GAP[face]} />}
    </div>
  );
}

/** The long date, as screen readers and the page title say it, whatever the date under the clock shows. */
export const formatDate = (d: Date) => formatDateAs(d, 'long');

const DATE_TEXT: Record<DateSize, string> = { small: 'text-base/[1.3]', medium: 'text-xl/[1.3]', large: 'text-[28px]/[1.25]' };

export function DateLine({ now, format = 'long', size = 'medium', className = '' }: { now: Date; format?: DateFormat; size?: DateSize; className?: string }) {
  return (
    <p className={`font-display text-secondary font-medium tracking-[-0.005em] ${format === 'numeric' || format === 'iso' ? 'tabular-nums' : ''} ${DATE_TEXT[size]} ${className}`}>
      {formatDateAs(now, format)}
    </p>
  );
}
