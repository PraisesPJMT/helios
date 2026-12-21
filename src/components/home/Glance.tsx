import { Link } from '@tanstack/react-router';
import { ListChecks } from 'lucide-react';
import { groupTasks, open, taskList } from '@/lib/tasks';
import { useNow } from '@/lib/use-now';

/** The day in one line, under the search bar. Reviews and build status join with the developer desk. */
export function Glance() {
  const now = useNow();
  const { items = [] } = taskList.use();
  const left = open(groupTasks(items, now).today).length;
  if (left === 0) return null;
  return (
    <p className="mt-6 flex justify-center">
      <Link to="/tasks" className="text-secondary hover:text-primary flex items-center gap-[7px] text-sm/[1.4] font-medium">
        <ListChecks size={16} />
        {left} {left === 1 ? 'task' : 'tasks'} left today
      </Link>
    </p>
  );
}
