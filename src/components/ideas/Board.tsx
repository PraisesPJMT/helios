import { useNavigate } from '@tanstack/react-router';
import { Image, LayoutGrid, Link, MousePointer2, MessageSquareText, StickyNote, Trash2 } from 'lucide-react';
import { type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  askText, askUrl, cardsIn, hasLink, type Idea, ideaList, onBoard, pickPrompt, placeCard, putBack, removal, shiftCard, summary,
} from '@/lib/ideas';
import { add } from '@/lib/list';
import { aiList, newId } from '@/lib/lists';
import { noteImages } from '@/lib/notes';
import { showToast } from '@/lib/toast';
import { Button, Chip } from '../ui/controls';
import { MakeTasks } from './MakeTasks';

type Tool = 'select' | 'card' | 'link' | 'group';
interface Box { x: number; y: number; w: number; h: number }
interface Drag { id: string; x: number; y: number; dx: number; dy: number; moved: boolean; pan?: { x: number; y: number } }

const TOOLS: [Tool | 'image' | 'ask', string, typeof Link, string?][] = [
  ['select', 'Select and move', MousePointer2, 'V'],
  ['card', 'Add an idea', StickyNote, 'N'],
  ['link', 'Join two ideas', Link, 'L'],
  ['group', 'Add a group', LayoutGrid, 'G'],
  ['image', 'Add a picture', Image],
  ['ask', 'Ask an assistant for more ideas', MessageSquareText],
];
const TILE = 'rounded-tile grid size-11 cursor-pointer place-items-center border text-secondary hover:text-primary';
const CARD = 'bg-raised rounded-control px-4 py-[13px] text-[15px]/[1.45] whitespace-pre-wrap break-words';
const FREE_WIDTH = 230;
const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' };

/** Where each board was last looked at, while the tab is open. */
const views = new Map<string, { x: number; y: number }>();

export function Board({ board, onBoards }: { board: Idea; onBoards: () => void }) {
  const { items = [] } = ideaList.use();
  const { items: links = [] } = aiList.use();
  const navigate = useNavigate();
  const here = useMemo(() => onBoard(items, board.id), [items, board.id]);
  const [pan, setPan] = useState(() => views.get(board.id) ?? { x: 0, y: 0 });
  const [tool, setTool] = useState<Tool>('select');
  const [selected, setSelected] = useState<string>();
  const [editing, setEditing] = useState<string>();
  const [fresh, setFresh] = useState<string>();
  const [linkFrom, setLinkFrom] = useState<string>();
  const [pointer, setPointer] = useState<{ x: number; y: number }>();
  const [drag, setDrag] = useState<Drag>();
  const [making, setMaking] = useState<Idea>();
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const picture = useRef<HTMLInputElement>(null);

  useEffect(() => void views.set(board.id, pan), [board.id, pan]);
  // So the tool keys work at once.
  useEffect(() => rootRef.current?.focus({ preventScroll: true }), []);

  // Where everything ended up, for the links and for dropping a card in a group.
  useLayoutEffect(() => {
    const content = contentRef.current?.getBoundingClientRect();
    if (!content) return;
    const next: Record<string, Box> = {};
    for (const [id, el] of nodes.current) {
      const r = el.getBoundingClientRect();
      next[id] = { x: r.left - content.left, y: r.top - content.top, w: r.width, h: r.height };
    }
    if (JSON.stringify(next) !== JSON.stringify(boxes)) setBoxes(next);
  });

  const node = (id: string) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(id, el);
    else nodes.current.delete(id);
  };
  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = rootRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left - pan.x, y: e.clientY - r.top - pan.y };
  };
  /** The middle of what is on screen, a little to the left so the card is centred. */
  const middle = () => {
    const r = rootRef.current!.getBoundingClientRect();
    return { x: r.width / 2 - pan.x - FREE_WIDTH / 2 + (Math.random() - 0.5) * 60, y: r.height / 2 - pan.y - 40 + (Math.random() - 0.5) * 60 };
  };

  const change = (id: string, patch: Partial<Idea>) => ideaList.update((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const create = (item: Omit<Idea, 'id' | 'board' | 'created'>, edit = true) => {
    const made: Idea = { ...item, id: newId(), board: board.id, created: Date.now() };
    ideaList.update((all) => add(all, made));
    setSelected(made.id);
    if (edit) {
      setEditing(made.id);
      setFresh(made.id);
    }
    setTool('select');
    return made;
  };
  const removeItem = (id: string) => {
    const gone = removal(items, id);
    if (gone.length === 0) return;
    const at = gone.map((item) => ({ item, at: items.indexOf(item) }));
    ideaList.update((all) => all.filter((i) => !gone.some((g) => g.id === i.id)));
    setSelected(undefined);
    const first = gone[0]!;
    const name = first.kind === 'link' ? 'Link' : first.kind === 'group' ? `“${first.text || 'Group'}”` : first.text ? `“${short(first.text)}”` : 'Idea';
    showToast(`${name} removed`, () => ideaList.update((all) => putBack(all, at)));
  };
  const finishEdit = (id: string, text: string) => {
    setEditing(undefined);
    const item = items.find((i) => i.id === id);
    if (!item) return;
    if (fresh === id && !text.trim() && !item.image) {
      // Made and left empty: it was never wanted.
      ideaList.update((all) => all.filter((i) => i.id !== id));
      setSelected(undefined);
    } else if (text !== item.text) change(id, { text: item.kind === 'card' ? text : text.trim() || item.text });
    setFresh(undefined);
    rootRef.current?.focus();
  };

  const ask = (idea?: string) => {
    const url = askUrl(links, askText(board.text, idea, here.filter((i) => i.kind === 'card').map((i) => i.text)));
    if (url) window.open(url, '_blank', 'noopener');
    else showToast('None of your AI links takes a question. Your board is unchanged. Add Claude, ChatGPT, Copilot or Perplexity in AI links.', () => void navigate({ to: '/settings/ai-links' }), 'Open AI links');
  };

  const addPictures = (files: FileList | null) => {
    for (const file of files ?? []) {
      const end = EXTENSION[file.type];
      if (!end) continue;
      const id = `${newId()}.${end}`;
      noteImages.update((all) => add(all, { id, data: file }));
      create({ kind: 'card', text: '', image: id, ...middle() }, false);
    }
  };

  const groupOf = (id?: string) => {
    const item = items.find((i) => i.id === id);
    return item?.kind === 'group' ? item : items.find((i) => i.id === item?.group);
  };
  const turnIntoTasks = () => {
    const group = groupOf(selected);
    if (group) setMaking(group);
    else showToast('No group is picked, so nothing changed. Click a group’s name, then press Turn group into tasks.');
  };

  // ---- Pointer

  /** The note, link and group tools act on a click, once the browser has finished moving focus. */
  const act = (e: MouseEvent, id?: string) => {
    e.stopPropagation();
    if (editing) return;
    rootRef.current?.focus({ preventScroll: true });
    const at = toBoard(e);
    const item = items.find((i) => i.id === id) ?? (id === board.id ? board : undefined);
    if (tool === 'link') {
      if (!item || item.kind === 'link') return setLinkFrom(undefined);
      if (!linkFrom) return setLinkFrom(item.id);
      if (linkFrom !== item.id && !hasLink(items, linkFrom, item.id)) create({ kind: 'link', text: '', x: 0, y: 0, from: linkFrom, to: item.id }, false);
      setLinkFrom(undefined);
    } else if (tool === 'card') {
      if (item?.kind === 'group') create({ kind: 'card', text: '', x: 0, y: 0, group: item.id });
      else if (!item) create({ kind: 'card', text: '', x: at.x - FREE_WIDTH / 2, y: at.y - 24 });
      else setSelected(item.id);
    } else if (tool === 'group' && !item) {
      create({ kind: 'group', text: 'New group', x: at.x - 135, y: at.y - 20 });
    }
  };
  /** Selecting, moving and panning start as soon as the button goes down. */
  const down = (e: PointerEvent, id?: string) => {
    if (e.button !== 0 || editing) return;
    e.stopPropagation();
    if (tool !== 'select') return;
    const item = items.find((i) => i.id === id);
    setSelected(item?.id ?? (id === board.id ? board.id : undefined));
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: id ?? '', x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false, ...(!id && { pan }) });
  };
  const move = (e: PointerEvent) => {
    if (tool === 'link' && linkFrom) setPointer(toBoard(e));
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const moved = drag.moved || Math.abs(dx) + Math.abs(dy) > 3;
    if (drag.pan) setPan({ x: drag.pan.x + dx, y: drag.pan.y + dy });
    setDrag({ ...drag, dx, dy, moved });
  };
  const up = (e: PointerEvent) => {
    if (!drag) return;
    // Firefox leaves focus on the page when a captured pointer is let go.
    rootRef.current?.focus({ preventScroll: true });
    setDrag(undefined);
    const item = items.find((i) => i.id === drag.id) ?? (drag.id === board.id ? board : undefined);
    if (!item || !drag.moved) return;
    if (item.kind !== 'card') return change(item.id, { x: item.x + drag.dx, y: item.y + drag.dy });
    const at = toBoard(e);
    const group = here.find((g) => g.kind === 'group' && g.id !== item.id && inside(boxes[g.id], at));
    if (group) {
      const before = cardsIn(items, group.id).find((c) => c.id !== item.id && boxes[c.id] && boxes[c.id]!.y + boxes[c.id]!.h / 2 > at.y);
      ideaList.update((all) => placeCard(all, item.id, { group: group.id, before: before?.id }));
    } else {
      const from = boxes[item.id] ?? { x: item.x, y: item.y };
      ideaList.update((all) => placeCard(all, item.id, { x: from.x + drag.dx, y: from.y + drag.dy }));
    }
  };

  // ---- Keys

  const key = (e: KeyboardEvent) => {
    if (editing || e.target !== e.currentTarget) return;
    const item = items.find((i) => i.id === selected) ?? (selected === board.id ? board : undefined);
    const shortcut = TOOLS.find(([, , , k]) => k && k.toLowerCase() === e.key.toLowerCase());
    if (shortcut && !e.metaKey && !e.ctrlKey && !e.altKey) {
      setTool(shortcut[0] as Tool);
      setLinkFrom(undefined);
    } else if (e.key === 'Escape') {
      setTool('select');
      setLinkFrom(undefined);
      setSelected(undefined);
    } else if (!item) {
      return;
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && item.kind !== 'board') {
      removeItem(item.id);
    } else if (e.key === 'Enter' && item.kind !== 'link') {
      setEditing(item.id);
    } else if (e.altKey && item.group && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      ideaList.update((all) => shiftCard(all, item.id, e.key === 'ArrowUp' ? -1 : 1));
    } else if (e.key.startsWith('Arrow') && !item.group && item.kind !== 'link') {
      const step = e.shiftKey ? 40 : 10;
      const [dx, dy] = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key] ?? [0, 0];
      change(item.id, { x: item.x + dx!, y: item.y + dy! });
    } else return;
    e.preventDefault();
  };

  // ---- Drawing

  const offset = (id: string) => (drag?.moved && drag.id === id ? { x: drag.dx, y: drag.dy } : { x: 0, y: 0 });
  const dragged = drag?.moved ? items.find((i) => i.id === drag.id && i.kind === 'card' && i.group) : undefined;
  const lines = here.filter((i) => i.kind === 'link');
  const cardProps = (card: Idea) => ({
    card,
    selected: selected === card.id,
    editing: editing === card.id,
    onDown: (e: PointerEvent) => down(e, card.id),
    onClick: (e: MouseEvent) => act(e, card.id),
    onEdit: () => setEditing(card.id),
    onDone: (text: string) => finishEdit(card.id, text),
    onVote: (by: number) => change(card.id, { votes: Math.max(0, (card.votes ?? 0) + by) }),
    onAsk: () => ask(card.text),
    onRemove: () => removeItem(card.id),
  });

  return (
    <div className="relative min-w-0 flex-1 overflow-hidden">
      <div
        ref={rootRef}
        tabIndex={-1}
        // The board's own V, N, L and G win over the shortcuts.
        data-own-keys
        role="application"
        aria-label={`Board: ${board.text}`}
        aria-roledescription="ideas board"
        onPointerDown={(e) => down(e)}
        onClick={(e) => act(e)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setDrag(undefined)}
        onKeyDown={key}
        onWheel={(e) => {
          if ((e.target as HTMLElement).closest('textarea')) return;
          setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
        }}
        className={`absolute inset-0 touch-none outline-none ${tool === 'select' ? (drag?.pan ? 'cursor-grabbing' : 'cursor-default') : 'cursor-crosshair'}`}
      >
        <div ref={contentRef} className="absolute top-0 left-0" style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}>
          <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width="1" height="1" aria-hidden>
            {lines.map((l) => {
              const d = curve(boxes[l.from!], boxes[l.to!], offset(l.from!), offset(l.to!));
              return d && (
                <g key={l.id}>
                  <path d={d} className={`fill-none ${selected === l.id ? 'stroke-accent' : 'stroke-strong'}`} strokeWidth={selected === l.id ? 2.5 : 1.5} />
                  <path d={d} className="pointer-events-[stroke] cursor-pointer fill-none stroke-transparent" strokeWidth={14} onPointerDown={(e) => down(e, l.id)} />
                </g>
              );
            })}
            {linkFrom && pointer && boxes[linkFrom] && (
              <path d={curve(boxes[linkFrom], { ...pointer, w: 0, h: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 })!} className="stroke-accent fill-none" strokeWidth={2} strokeDasharray="6 5" />
            )}
          </svg>

          <Placed x={board.x} y={board.y} shift={offset(board.id)}>
            <div
              ref={node(board.id)}
              role="button"
              aria-label={`Question: ${board.text}`}
              onPointerDown={(e) => down(e, board.id)}
              onClick={(e) => act(e, board.id)}
              onDoubleClick={() => setEditing(board.id)}
              className={`bg-accent text-accent-contrast rounded-control flex w-[250px] flex-col gap-2 px-[18px] py-4 ${linkFrom === board.id || selected === board.id ? 'ring-accent ring-2 ring-offset-2 ring-offset-canvas' : ''}`}
            >
              {editing === board.id ? (
                <AutoText value={board.text} onDone={(text) => finishEdit(board.id, text)} className="text-base/[1.35] font-semibold" />
              ) : (
                <span className="text-base/[1.35] font-semibold break-words">{board.text}</span>
              )}
              <span className="text-[13px]/[1.4] font-medium">The question we started from</span>
            </div>
          </Placed>

          {here.filter((i) => i.kind === 'group').map((group) => (
            <Placed key={group.id} x={group.x} y={group.y} shift={offset(group.id)}>
              <section
                ref={node(group.id)}
                aria-label={`Group: ${group.text}`}
                onPointerDown={(e) => down(e, group.id)}
                onClick={(e) => act(e, group.id)}
                className={`bg-surface rounded-card flex w-[270px] flex-col gap-2.5 border px-[19px] pt-[15px] pb-[19px] ${
                  selected === group.id || linkFrom === group.id ? 'border-accent inset-ring-accent inset-ring' : 'border-subtle'
                }`}
              >
                {editing === group.id ? (
                  <AutoText value={group.text} onDone={(text) => finishEdit(group.id, text)} className="text-accent text-sm/[1.4] font-medium" />
                ) : (
                  <h2 onDoubleClick={() => setEditing(group.id)} className="text-accent mb-1 cursor-default text-sm/[1.4] font-medium break-words">{group.text}</h2>
                )}
                {cardsIn(items, group.id).map((card) => (
                  <div key={card.id} ref={node(card.id)} className={dragged?.id === card.id ? 'opacity-30' : ''}>
                    <Card {...cardProps(card)} />
                  </div>
                ))}
                {cardsIn(items, group.id).length === 0 && <p className="text-tertiary text-[13px]/[1.4] font-medium">Drag ideas here, or pick the note tool and click this group.</p>}
              </section>
            </Placed>
          ))}

          {here.filter((i) => i.kind === 'card' && !i.group).map((card) => (
            <Placed key={card.id} x={card.x} y={card.y} shift={offset(card.id)}>
              <div ref={node(card.id)} style={{ width: FREE_WIDTH }}>
                <Card {...cardProps(card)} free />
              </div>
            </Placed>
          ))}

          {dragged && boxes[dragged.id] && (
            <div className="pointer-events-none absolute opacity-90 shadow-lg" style={{ left: boxes[dragged.id]!.x + drag!.dx, top: boxes[dragged.id]!.y + drag!.dy, width: boxes[dragged.id]!.w }}>
              <div className={`${CARD} border-subtle border`}>{dragged.text || 'Write an idea'}</div>
            </div>
          )}
        </div>
      </div>

      <header className="pointer-events-none absolute inset-x-10 top-8 flex items-start justify-between gap-6">
        <div className="pointer-events-auto flex min-w-0 flex-col gap-1">
          <h1 className="font-display truncate text-[44px]/[1.1] font-medium tracking-[-0.02em]" title={board.text}>{board.text}</h1>
          <p className="text-secondary text-[15px]/[1.45]">
            {summary(items, board.id)}{' · '}
            <button type="button" onClick={onBoards} className="text-accent cursor-pointer font-medium hover:underline">Boards</button>
          </p>
        </div>
        <div className="pointer-events-auto mt-1.5 flex shrink-0 gap-2.5">
          <Button onClick={() => create({ kind: 'card', text: pickPrompt(items, board.id), ...middle() }, false)}>Give me a prompt</Button>
          <Button look="primary" onClick={turnIntoTasks}>Turn group into tasks</Button>
        </div>
      </header>

      <nav aria-label="Board tools" className="bg-surface border-subtle rounded-card absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-0.5 border p-[5px]">
        {TOOLS.map(([name, label, Icon, k]) => {
          const on = tool === name;
          return (
            <button
              key={name}
              type="button"
              aria-label={label}
              aria-pressed={name === 'image' || name === 'ask' ? undefined : on}
              title={k ? `${label} (${k})` : label}
              onClick={() => {
                setLinkFrom(undefined);
                if (name === 'image') picture.current?.click();
                else if (name === 'ask') ask();
                else setTool(name);
                rootRef.current?.focus();
              }}
              className={`${TILE} ${on ? 'bg-inset border-strong !text-primary' : 'border-transparent'}`}
            >
              <Icon size={20} />
            </button>
          );
        })}
        <input ref={picture} type="file" accept="image/*" multiple hidden onChange={(e) => { addPictures(e.target.files); e.target.value = ''; }} />
      </nav>
      {tool === 'link' && (
        <p role="status" className="bg-raised border-subtle rounded-control text-secondary absolute bottom-[92px] left-1/2 -translate-x-1/2 border px-3 py-1.5 text-[13px]/[1.4] font-medium">
          {linkFrom ? 'Now click the one to join it to. Escape stops.' : 'Click an idea, a group or the question, then another.'}
        </p>
      )}
      {making && <MakeTasks group={making} onClose={() => setMaking(undefined)} />}
    </div>
  );
}

const short = (text: string) => (text.length > 40 ? `${text.slice(0, 38)}…` : text);
const inside = (box: Box | undefined, at: { x: number; y: number }) => !!box && at.x >= box.x && at.x <= box.x + box.w && at.y >= box.y && at.y <= box.y + box.h;

/** A gentle curve from the side of one box to the facing side of the other. */
function curve(a: Box | undefined, b: Box | undefined, da: { x: number; y: number }, db: { x: number; y: number }): string | undefined {
  if (!a || !b) return undefined;
  const [ax, ay, bx, by] = [a.x + da.x, a.y + da.y + a.h / 2, b.x + db.x, b.y + db.y + b.h / 2];
  const right = bx + b.w / 2 >= ax + a.w / 2;
  const s = { x: right ? ax + a.w : ax, y: ay };
  const e = { x: right ? bx : bx + b.w, y: by };
  const bend = Math.max(40, Math.abs(e.x - s.x) / 2) * (right ? 1 : -1);
  return `M${s.x} ${s.y} C${s.x + bend} ${s.y} ${e.x - bend} ${e.y} ${e.x} ${e.y}`;
}

function Placed({ x, y, shift, children }: { x: number; y: number; shift: { x: number; y: number }; children: ReactNode }) {
  return <div className="absolute" style={{ left: x + shift.x, top: y + shift.y }}>{children}</div>;
}

interface CardProps {
  card: Idea;
  free?: boolean;
  selected: boolean;
  editing: boolean;
  onDown: (e: PointerEvent) => void;
  onClick: (e: MouseEvent) => void;
  onEdit: () => void;
  onDone: (text: string) => void;
  onVote: (by: number) => void;
  onAsk: () => void;
  onRemove: () => void;
}

function Card({ card, free, selected, editing, onDown, onClick, onEdit, onDone, onVote, onAsk, onRemove }: CardProps) {
  const votes = card.votes ?? 0;
  return (
    <div className="flex flex-col gap-2">
      <div
        role="button"
        aria-label={card.text || (card.image ? 'Picture' : 'Empty idea')}
        aria-pressed={selected}
        onPointerDown={onDown}
        onClick={onClick}
        onDoubleClick={onEdit}
        className={`${CARD} ${free ? 'border-subtle border' : ''} ${selected ? 'inset-ring-accent inset-ring-2' : ''}`}
      >
        {card.image && <Picture id={card.image} />}
        {editing ? (
          <AutoText value={card.text} placeholder={card.image ? 'Add a caption' : 'Write an idea'} onDone={onDone} />
        ) : card.text ? (
          <span className={card.image ? 'mt-2 block text-sm/[1.4]' : ''}>{card.text}</span>
        ) : (
          !card.image && <span className="text-tertiary">Write an idea</span>
        )}
      </div>
      {selected && !editing && (
        <div className="flex flex-wrap gap-2">
          <Chip
            selected={votes > 0}
            title="Click to add a vote. Shift-click takes one away."
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => onVote(e.shiftKey || e.altKey ? -1 : 1)}
          >
            {votes === 0 ? 'Vote' : `${votes} ${votes === 1 ? 'vote' : 'votes'}`}
          </Chip>
          {card.text && <Chip selected={false} onPointerDown={(e) => e.stopPropagation()} onClick={onAsk}>Expand idea</Chip>}
          <Chip selected={false} aria-label="Remove" title="Remove (Delete)" onPointerDown={(e) => e.stopPropagation()} onClick={onRemove}>
            <Trash2 size={14} className="my-[2px]" />
          </Chip>
        </div>
      )}
    </div>
  );
}

function Picture({ id }: { id: string }) {
  const { items = [] } = noteImages.use();
  const data = items.find((i) => i.id === id)?.data;
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!data) return;
    const made = URL.createObjectURL(data);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [data]);
  return url ? <img src={url} alt="" draggable={false} className="rounded-[6px] w-full" /> : <span className="text-tertiary block text-sm">Picture not here yet</span>;
}

/** Grows with what is typed. Enter or leaving it saves; Shift + Enter starts a new line; Escape keeps what was there. */
function AutoText({ value, placeholder, className = '', onDone }: { value: string; placeholder?: string; className?: string; onDone: (text: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(value);
  const done = useRef(false);
  const finish = (result: string) => {
    if (done.current) return;
    done.current = true;
    onDone(result);
  };
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={text}
      aria-label={placeholder ?? 'Text'}
      placeholder={placeholder}
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => finish(text)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          finish(text);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finish(value);
        }
      }}
      className={`placeholder:text-tertiary block w-full resize-none overflow-hidden bg-transparent outline-none ${className}`}
    />
  );
}
