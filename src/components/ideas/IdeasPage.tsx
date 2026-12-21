import { useNavigate, useSearch } from '@tanstack/react-router';
import { Lightbulb, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { boardsOf, type Idea, ideaList, newBoard, putBack, removal, summary, type Template, TEMPLATES } from '@/lib/ideas';
import { add } from '@/lib/list';
import { newId } from '@/lib/lists';
import { showToast } from '@/lib/toast';
import { AppRail } from '../AppRail';
import { Button, Chip } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { StorageProblem } from '../ui/ListManager';
import { Board } from './Board';

export function IdeasPage() {
  const { board: wanted } = useSearch({ from: '/ideas' });
  const navigate = useNavigate();
  const { items, failed } = ideaList.use();
  const [listing, setListing] = useState(false);
  const boards = boardsOf(items ?? []);
  const board = wanted === 'new' ? undefined : (boards.find((b) => b.id === wanted) ?? boards[0]);
  const open = (id: string) => void navigate({ to: '/ideas', search: { board: id } });

  return (
    <div className="flex h-dvh">
      <AppRail />
      {!items ? (
        <main className="flex-1" />
      ) : board ? (
        <main className="relative flex min-w-0 flex-1">
          <Board key={board.id} board={board} onBoards={() => setListing(true)} />
          {failed && <div className="absolute inset-x-10 top-36"><StorageProblem onRetry={ideaList.retry} /></div>}
        </main>
      ) : (
        <NewBoard onStart={open} onBack={boards[0] && (() => open(boards[0]!.id))} />
      )}
      {listing && <Boards boards={boards} items={items ?? []} current={board?.id} onOpen={open} onNew={() => void navigate({ to: '/ideas', search: { board: 'new' } })} onClose={() => setListing(false)} />}
    </div>
  );
}

function NewBoard({ onStart, onBack }: { onStart: (id: string) => void; onBack?: () => void }) {
  const [question, setQuestion] = useState('');
  const [template, setTemplate] = useState<Template>('blank');
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-10 py-8">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="font-display text-[44px]/[1.1] font-medium tracking-[-0.02em]">Ideas</h1>
        {onBack && <Button look="ghost" onClick={onBack}>Back to the board</Button>}
      </div>
      <form
        className="flex flex-col items-center gap-[22px] py-[120px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!question.trim()) return setError('Type the question first. It sits in the middle of the board.');
          const made = newBoard(question, template, Date.now(), newId);
          ideaList.update((all) => add(all, ...made));
          onStart(made[0]!.id);
        }}
      >
        <Lightbulb size={40} strokeWidth={1.5} className="text-accent" />
        <h2 className="font-display text-[28px]/[1.2] font-medium tracking-[-0.01em]">What are you trying to work out?</h2>
        <div className="w-[560px] max-w-full">
          <Field
            label="Question"
            help="This sits in the middle of the board"
            error={error}
            value={question}
            placeholder="How might we make sync feel safe?"
            autoFocus
            spellCheck
            onChange={(value) => {
              setQuestion(value);
              setError(null);
            }}
          />
        </div>
        <div role="group" aria-label="Or start from" className="flex flex-col items-center gap-2.5">
          <span className="text-base/[1.35] font-semibold">Or start from</span>
          <div className="flex flex-wrap justify-center gap-2">
            {(Object.keys(TEMPLATES) as Template[]).map((t) => (
              <Chip key={t} selected={template === t} onClick={() => setTemplate(t)}>{TEMPLATES[t]}</Chip>
            ))}
          </div>
        </div>
        <Button look="primary" type="submit">Start board</Button>
      </form>
    </main>
  );
}

interface BoardsProps {
  boards: Idea[];
  items: Idea[];
  current?: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  onClose: () => void;
}

function Boards({ boards, items, current, onOpen, onNew, onClose }: BoardsProps) {
  return (
    <Dialog title="Boards" action="New board" cancel="Close" width={520} onSave={onNew} onClose={onClose}>
      <ul className="-mx-2 flex max-h-[50vh] flex-col overflow-y-auto">
        {boards.map((b) => (
          <li key={b.id} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onOpen(b.id);
                onClose();
              }}
              aria-current={b.id === current}
              className={`rounded-control flex min-w-0 flex-1 cursor-pointer flex-col items-start px-2 py-2 text-left hover:bg-inset ${b.id === current ? 'text-accent' : ''}`}
            >
              <span className="w-full truncate text-[15px]/[1.45] font-medium">{b.text}</span>
              <span className="text-tertiary text-[13px]/[1.4] font-medium">{summary(items, b.id)}</span>
            </button>
            <button
              type="button"
              aria-label={`Remove “${b.text}”`}
              title="Remove board"
              onClick={() => {
                const gone = removal(ideaList.get(), b.id);
                const at = gone.map((item) => ({ item, at: ideaList.get().indexOf(item) }));
                ideaList.update((all) => all.filter((i) => !gone.some((g) => g.id === i.id)));
                // Closed, so the toast's Undo can be pressed.
                onClose();
                showToast(`“${b.text}” removed`, () => ideaList.update((all) => putBack(all, at)));
              }}
              className="text-secondary hover:text-primary rounded-control grid size-10 shrink-0 cursor-pointer place-items-center"
            >
              <Trash2 size={18} />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
