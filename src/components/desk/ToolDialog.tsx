import { CircleAlert, CircleCheck } from 'lucide-react';
import { type ReactNode, useEffect, useId, useState } from 'react';
import {
  colourText, describeCron, diffLines, type DiffLine, fromBase64Text, HASHES, hashText, jsonToTypeScript, MAX_DIFF_LINES, nextRuns,
  readColour, readCron, readJson, readTimestamp, relativeTime, toBase64Text, uuidV4, uuidV7,
} from '@/lib/devtools';
import { snippetList } from '@/lib/desk';
import { add, remove } from '@/lib/list';
import { newId } from '@/lib/lists';
import { showToast } from '@/lib/toast';
import { Button, Chip } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { inputClass } from '../ui/Field';

export const TOOLS = ['JSON', 'Base64', 'UUID', 'Timestamp', 'Colour', 'Hash', 'Cron', 'Diff'] as const;
export type Tool = (typeof TOOLS)[number];

/** What a tool made: the text to copy, and a word on whether the input made sense. */
interface Output {
  text: string;
  /** Shown in place of the text, such as coloured diff lines. */
  view?: ReactNode;
  status?: { ok: boolean; words: string };
}

const PANE = 'bg-inset rounded-control min-h-[170px] w-full resize-none p-3.5 font-mono text-[13px]/[1.6] outline-none focus:inset-ring focus:inset-ring-accent';

function Pane({ label, value, onChange, placeholder, rows = 8 }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <label htmlFor={id} className="text-sm/[1.4] font-medium">{label}</label>
      <textarea id={id} rows={rows} value={value} spellCheck={false} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={PANE} />
    </div>
  );
}

function Result({ output, onOutput }: { output: Output; onOutput: (o: Output) => void }) {
  // The footer copies and saves what is shown here.
  useEffect(() => onOutput(output), [output.text, output.status?.words, output.status?.ok]);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <span className="text-sm/[1.4] font-medium">Result</span>
      <output aria-live="polite" className={`${PANE} overflow-auto whitespace-pre-wrap break-all`}>{output.view ?? output.text}</output>
    </div>
  );
}

function Modes<M extends string>({ label, modes, mode, onMode }: { label: string; modes: Record<M, string>; mode: M; onMode: (m: M) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {(Object.keys(modes) as M[]).map((m) => <Chip key={m} selected={m === mode} onClick={() => onMode(m)}>{modes[m]}</Chip>)}
    </div>
  );
}

const DiffView = ({ lines }: { lines: DiffLine[] }) => (
  <>
    {lines.map((l, i) => (
      <span key={i} className={`block ${l.kind === 'added' ? 'text-success' : l.kind === 'removed' ? 'text-danger' : ''}`}>
        {l.kind === 'added' ? '+ ' : l.kind === 'removed' ? '- ' : '  '}{l.text || ' '}
      </span>
    ))}
  </>
);

function diffOutput(before: string, after: string): Output {
  if (!before && !after) return { text: '' };
  if (before.split('\n').length > MAX_DIFF_LINES || after.split('\n').length > MAX_DIFF_LINES) {
    return { text: '', status: { ok: false, words: `Up to ${MAX_DIFF_LINES} lines a side` } };
  }
  const lines = diffLines(before, after);
  const changed = lines.filter((l) => l.kind !== 'same').length;
  const text = lines.map((l) => (l.kind === 'added' ? '+ ' : l.kind === 'removed' ? '- ' : '  ') + l.text).join('\n');
  return { text, view: <DiffView lines={lines} />, status: { ok: true, words: changed ? `${changed} ${changed === 1 ? 'line' : 'lines'} changed` : 'The same' } };
}

type Panes = (output: Output) => ReactNode;

// ---- The tools. Each gives back its panes, and what to copy.

const JSON_MODES = { format: 'Format', minify: 'Minify', ts: 'To TypeScript', diff: 'Diff' };

function JsonTool({ panes }: { panes: Panes }) {
  const [mode, setMode] = useState<keyof typeof JSON_MODES>('format');
  const [text, setText] = useState('');
  const [other, setOther] = useState('');
  let output: Output = { text: '' };
  if (mode === 'diff') {
    const a = readJson(text);
    const b = readJson(other);
    output = text && other && 'value' in a && 'value' in b
      ? diffOutput(JSON.stringify(a.value, null, 2), JSON.stringify(b.value, null, 2))
      : { text: '', status: text && other ? { ok: false, words: 'value' in a ? 'The second is not valid JSON' : 'The first is not valid JSON' } : undefined };
  } else if (text.trim()) {
    const read = readJson(text);
    if ('problem' in read) output = { text: '', status: { ok: false, words: read.problem } };
    else {
      const result = mode === 'format' ? JSON.stringify(read.value, null, 2) : mode === 'minify' ? JSON.stringify(read.value) : jsonToTypeScript(read.value);
      output = { text: result, status: { ok: true, words: 'Valid JSON' } };
    }
  }
  return (
    <>
      <Modes label="What to do" modes={JSON_MODES} mode={mode} onMode={setMode} />
      {mode === 'diff' ? (
        <>
          <div className="flex gap-3.5 max-[700px]:flex-col">
            <Pane label="Before" value={text} onChange={setText} placeholder='{"id": 1}' />
            <Pane label="After" value={other} onChange={setOther} placeholder='{"id": 2}' />
          </div>
          {panes(output)}
        </>
      ) : (
        <div className="flex gap-3.5 max-[700px]:flex-col">
          <Pane label="Paste here" value={text} onChange={setText} placeholder='{"id":42,"event":"delivery.failed"}' />
          {panes(output)}
        </div>
      )}
    </>
  );
}

const BASE64_MODES = { encode: 'Encode', decode: 'Decode', url: 'Encode for addresses' };

function Base64Tool({ panes }: { panes: Panes }) {
  const [mode, setMode] = useState<keyof typeof BASE64_MODES>('encode');
  const [text, setText] = useState('');
  let output: Output = { text: '' };
  if (text) {
    if (mode === 'decode') {
      const read = fromBase64Text(text);
      output = 'value' in read ? { text: read.value, status: { ok: true, words: 'Decoded as UTF-8' } } : { text: '', status: { ok: false, words: read.problem } };
    } else output = { text: toBase64Text(text, mode === 'url') };
  }
  return (
    <>
      <Modes label="What to do" modes={BASE64_MODES} mode={mode} onMode={setMode} />
      <div className="flex gap-3.5 max-[700px]:flex-col">
        <Pane label={mode === 'decode' ? 'Base64' : 'Text'} value={text} onChange={setText} />
        {panes(output)}
      </div>
    </>
  );
}

const UUID_MODES = { v4: 'Random (v4)', v7: 'By time (v7)' };

function UuidTool({ panes }: { panes: Panes }) {
  const [mode, setMode] = useState<keyof typeof UUID_MODES>('v4');
  const [count, setCount] = useState('5');
  const [made, setMade] = useState('');
  const n = Math.min(100, Math.max(1, Math.floor(Number(count)) || 1));
  const make = () => setMade(Array.from({ length: n }, () => (mode === 'v4' ? uuidV4() : uuidV7())).join('\n'));
  useEffect(make, [mode, n]);
  return (
    <>
      <div className="flex flex-wrap items-end gap-3.5">
        <Modes label="Kind" modes={UUID_MODES} mode={mode} onMode={setMode} />
        <label className="flex items-center gap-2 text-sm/[1.4] font-medium">
          How many
          <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(e.target.value)} className={`${inputClass(false)} w-20`} />
        </label>
        <Button onClick={make}>Make new ones</Button>
      </div>
      {panes({ text: made })}
    </>
  );
}

function TimestampTool({ panes }: { panes: Panes }) {
  const [text, setText] = useState(() => String(Math.floor(Date.now() / 1000)));
  const ms = readTimestamp(text);
  let output: Output = { text: '' };
  if (text.trim() && ms === undefined) output = { text: '', status: { ok: false, words: 'Not a time. Try 1798020000, 2026-12-21 or 2026-12-21T09:30:00Z.' } };
  else if (ms !== undefined) {
    const d = new Date(ms);
    output = {
      text: [
        `Local     ${d.toLocaleString([], { dateStyle: 'full', timeStyle: 'long' })}`,
        `UTC       ${d.toISOString()}`,
        `Relative  ${relativeTime(ms, Date.now())}`,
        `Seconds   ${Math.floor(ms / 1000)}`,
        `Millis    ${ms}`,
      ].join('\n'),
      status: { ok: true, words: !/^-?\d+(\.\d+)?$/.test(text.trim()) ? 'Read as a date' : Math.abs(Number(text)) < 1e11 ? 'Read as seconds' : 'Read as milliseconds' },
    };
  }
  return (
    <div className="flex gap-3.5 max-[700px]:flex-col">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Pane label="Seconds, milliseconds or a date" value={text} onChange={setText} rows={3} />
        <div><Button onClick={() => setText(String(Math.floor(Date.now() / 1000)))}>Now</Button></div>
      </div>
      {panes(output)}
    </div>
  );
}

function ColourTool({ panes }: { panes: Panes }) {
  const [text, setText] = useState('#c2410c');
  const colour = readColour(text);
  const t = colour && colourText(colour);
  const output: Output = !text.trim() ? { text: '' } : t ? { text: `${t.hex}\n${t.rgb}\n${t.hsl}`, status: { ok: true, words: 'Read' } } : { text: '', status: { ok: false, words: 'Not a colour. Try #c2410c, rgb(194 65 12) or hsl(21 88% 40%).' } };
  return (
    <div className="flex gap-3.5 max-[700px]:flex-col">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Pane label="Hex, rgb() or hsl()" value={text} onChange={setText} rows={3} />
        {/* The one place a raw colour belongs: it is the person's own. */}
        {t && <span aria-hidden className="rounded-control border-strong h-16 border" style={{ background: t.hex }} />}
      </div>
      {panes(output)}
    </div>
  );
}

function HashTool({ panes }: { panes: Panes }) {
  const [algorithm, setAlgorithm] = useState<(typeof HASHES)[number]>('SHA-256');
  const [text, setText] = useState('');
  const [hash, setHash] = useState('');
  useEffect(() => {
    let current = true;
    void hashText(text, algorithm).then((h) => current && setHash(h));
    return () => {
      current = false;
    };
  }, [text, algorithm]);
  return (
    <>
      <Modes label="Kind" modes={Object.fromEntries(HASHES.map((h) => [h, h])) as Record<(typeof HASHES)[number], string>} mode={algorithm} onMode={setAlgorithm} />
      <div className="flex gap-3.5 max-[700px]:flex-col">
        <Pane label="Text" value={text} onChange={setText} />
        {panes({ text: hash, status: { ok: true, words: 'MD5 is left out: browsers no longer make it' } })}
      </div>
    </>
  );
}

function CronTool({ panes }: { panes: Panes }) {
  const [text, setText] = useState('0 9 * * 1-5');
  const cron = readCron(text);
  let output: Output = { text: '' };
  if (text.trim()) {
    if ('problem' in cron) output = { text: '', status: { ok: false, words: cron.problem } };
    else {
      const runs = nextRuns(cron, Date.now(), 5).map((ms) => new Date(ms).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
      output = { text: `${describeCron(cron)}.\n\nNext, in this computer's time:\n${runs.join('\n') || 'Not in the next five years'}`, status: { ok: true, words: 'Valid cron' } };
    }
  }
  return (
    <div className="flex gap-3.5 max-[700px]:flex-col">
      <Pane label="Minute, hour, day, month, weekday" value={text} onChange={setText} rows={3} />
      {panes(output)}
    </div>
  );
}

function DiffTool({ panes }: { panes: Panes }) {
  const [before, setBefore] = useState('');
  const [after, setAfter] = useState('');
  return (
    <>
      <div className="flex gap-3.5 max-[700px]:flex-col">
        <Pane label="Before" value={before} onChange={setBefore} />
        <Pane label="After" value={after} onChange={setAfter} />
      </div>
      {panes(diffOutput(before, after))}
    </>
  );
}

const BODIES: Record<Tool, (props: { panes: Panes }) => ReactNode> = {
  JSON: JsonTool, Base64: Base64Tool, UUID: UuidTool, Timestamp: TimestampTool, Colour: ColourTool, Hash: HashTool, Cron: CronTool, Diff: DiffTool,
};

/** Keeps the latest output where the footer can reach it, without the tool knowing about the footer. */
export function ToolDialog({ tool, onClose }: { tool: Tool; onClose: () => void }) {
  const [output, setOutput] = useState<Output>({ text: '' });
  const Body = BODIES[tool];
  const panes: Panes = (o) => <Result output={o} onOutput={setOutput} />;
  const status = output.status;
  return (
    <Dialog
      title={tool}
      action="Copy result"
      cancel="Close"
      width={860}
      onSave={async () => {
        if (output.text) {
          await navigator.clipboard.writeText(output.text).catch(() => {});
          showToast('Result copied');
        }
        return false;
      }}
      extra={
        <>
          <Button
            look="ghost"
            disabled={!output.text}
            onClick={() => {
              const snippet = { id: newId(), title: `${tool} result`, code: output.text };
              snippetList.update((all) => add(all, snippet));
              showToast('Saved to snippets', () => snippetList.update((all) => remove(all, snippet.id)));
            }}
          >
            Save as snippet
          </Button>
          {status && (
            <p className={`flex items-center gap-2 text-[13px]/[1.4] font-medium ${status.ok ? 'text-secondary' : 'text-danger'}`}>
              {status.ok ? <CircleCheck size={18} className="text-success shrink-0" /> : <CircleAlert size={18} className="shrink-0" />}
              {status.words}
            </p>
          )}
        </>
      }
      onClose={onClose}
    >
      <Body panes={panes} />
    </Dialog>
  );
}
