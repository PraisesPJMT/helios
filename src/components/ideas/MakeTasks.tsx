import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { cardsIn, type Idea, ideaList, tasksFrom } from '@/lib/ideas';
import { add, remove } from '@/lib/list';
import { newId } from '@/lib/lists';
import { projectsOf, taskList } from '@/lib/tasks';
import { showToast } from '@/lib/toast';
import { Checkbox } from '../ui/Checkbox';
import { Chip } from '../ui/controls';
import { Dialog } from '../ui/Dialog';

/** The ideas in a group become tasks. The board stays as it is. */
export function MakeTasks({ group, onClose }: { group: Idea; onClose: () => void }) {
  const navigate = useNavigate();
  const cards = cardsIn(ideaList.get(), group.id).filter((c) => c.text.trim());
  const { items: tasks = [] } = taskList.use();
  const projects = projectsOf(tasks);
  // The group's name is a good project when there is one by that name.
  const [project, setProject] = useState(projects.find((p) => p.toLowerCase() === group.text.toLowerCase()) ?? '');
  const [rows, setRows] = useState(() => cards.map((card) => ({ card, title: card.text.trim().replace(/\s+/g, ' '), on: true })));
  const chosen = rows.filter((r) => r.on && r.title.trim());
  const set = (n: number, patch: Partial<(typeof rows)[number]>) => setRows((all) => all.map((r, i) => (i === n ? { ...r, ...patch } : r)));

  return (
    <Dialog
      title={`Turn “${group.text}” into tasks`}
      detail={cards.length > 0 ? 'Pick the ideas that are ready. The board stays as it is.' : 'This group has no ideas with words in them yet. Add some, then try again.'}
      action={chosen.length === 1 ? 'Create 1 task' : `Create ${chosen.length} tasks`}
      busy={chosen.length === 0}
      width={520}
      onSave={() => {
        const made = tasksFrom(chosen, project || undefined, new Date(), newId);
        taskList.update((all) => add(all, ...made));
        showToast(`${made.length === 1 ? '1 task' : `${made.length} tasks`} added from “${group.text}”`, () => taskList.update((all) => remove(all, ...made.map((t) => t.id))));
        void navigate({ to: '/tasks' });
      }}
      onClose={onClose}
    >
      {rows.length > 0 && (
        <ul className="flex flex-col">
          {rows.map((row, n) => (
            <li key={row.card.id} className="py-row flex items-center gap-2.5">
              <Checkbox label={`Make a task of “${row.card.text}”`} checked={row.on} onChange={(on) => set(n, { on })} />
              <input
                aria-label="Task name"
                value={row.title}
                onChange={(e) => set(n, { title: e.target.value })}
                className={`min-w-0 flex-1 rounded-[4px] bg-transparent text-[15px]/[1.45] outline-none focus:underline ${row.on ? 'text-primary' : 'text-tertiary'}`}
              />
              <span className="text-tertiary shrink-0 text-[13px]/[1.4] font-medium">{row.on ? project || 'Today' : 'Skip'}</span>
            </li>
          ))}
        </ul>
      )}
      <div role="group" aria-label="Add to" className="flex flex-col gap-2">
        <span className="text-base/[1.35] font-semibold">Add to</span>
        <div className="flex flex-wrap gap-2">
          <Chip selected={project === ''} onClick={() => setProject('')}>No project</Chip>
          {projects.map((p) => <Chip key={p} selected={project === p} onClick={() => setProject(p)}>{p}</Chip>)}
          {/* A project is one word, as in "#work". */}
          {!projects.some((p) => p.toLowerCase() === group.text.toLowerCase()) && /^\S+$/.test(group.text.trim()) && (
            <Chip selected={project === group.text.trim()} onClick={() => setProject(group.text.trim())}>New: {group.text.trim()}</Chip>
          )}
        </div>
      </div>
    </Dialog>
  );
}
