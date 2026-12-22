import { describe, expect, it } from 'vitest';
import { dueReminders, taskReminders } from './reminders';
import {
  blankTask, dayText, dueText, finish, groupTasks, nextDate, readLink, readTaskText, reminderText, reopen, type Task, understoodText,
} from './tasks';

const now = new Date(2026, 11, 21, 10, 42); // a Monday
const task = (over: Partial<Task> = {}): Task => ({ ...blankTask(), id: 't', title: 'Task', date: '2026-12-21', saved: 0, ...over });

describe('readTaskText', () => {
  const read = (text: string, projects?: string[]) => readTaskText(text, now, projects);
  it('finds the day, the time and the project', () => {
    const found = read('Ship docs friday 5pm #work');
    expect(found).toEqual({ title: 'Ship docs', date: '2026-12-25', time: 1020, project: 'Work' });
    expect(understoodText(found, found.date!, true)).toBe('Ship docs, Friday 25 December 17:00, Work');
  });
  it('leaves plain text and issue numbers alone', () => {
    expect(read('Review 3 designs in PR #482')).toEqual({ title: 'Review 3 designs in PR #482' });
    expect(read('Stand by the door')).toEqual({ title: 'Stand by the door' });
  });
  it('keeps the spelling a project already has', () => {
    expect(read('Test #API', ['api']).project).toBe('api');
  });
  it('knows "before" and "by"', () => {
    expect(read('Review migration before 14:00')).toEqual({ title: 'Review migration', time: 840, before: true });
    expect(read('Ship docs by friday')).toEqual({ title: 'Ship docs', date: '2026-12-25' });
  });
  it('knows "every"', () => {
    expect(read('Water plants every friday')).toEqual({ title: 'Water plants', date: '2026-12-25', repeat: { every: 1, unit: 'week' } });
    expect(read('Stretch every weekday 9am')).toEqual({ title: 'Stretch', time: 540, repeat: { every: 1, unit: 'weekday' } });
  });
  it('has no title when only a project was typed', () => {
    expect(read('#work').title).toBe('');
    expect(read('').title).toBe('');
  });
});

describe('repeating', () => {
  it('finds the next day', () => {
    expect(nextDate('2026-12-21', { every: 1, unit: 'day' }, now)).toBe('2026-12-22');
    expect(nextDate('2026-12-25', { every: 2, unit: 'week' }, now)).toBe('2027-01-08');
    expect(nextDate('2026-12-25', { every: 1, unit: 'weekday' }, now)).toBe('2026-12-28');
  });
  it('never comes back in the past', () => {
    expect(nextDate('2026-12-01', { every: 1, unit: 'week' }, now)).toBe('2026-12-22');
  });
  it('returns to the 31st after a short month', () => {
    const monthly = { every: 1, unit: 'month' as const, day: 31 };
    expect(nextDate('2027-01-31', monthly, now)).toBe('2027-02-28');
    expect(nextDate('2027-02-28', monthly, now)).toBe('2027-03-31');
  });
  it('leaves the next one when ticked, and takes it back', () => {
    const daily = task({ repeat: { every: 1, unit: 'day' }, steps: [{ id: 's', title: 'Step', done: true }] });
    const ticked = finish([daily], 't', now, 'n');
    expect(ticked).toHaveLength(2);
    expect(ticked[1]).toMatchObject({ id: 'n', date: '2026-12-22', steps: [{ done: false }] });
    expect(ticked[1]!.done).toBeUndefined();
    expect(finish(ticked, 't', now, 'again')).toBe(ticked);
    expect(reopen(ticked, 't')).toEqual([daily]);
  });
  it('keeps a next one that was changed since', () => {
    const [done, next] = finish([task({ repeat: { every: 1, unit: 'day' } })], 't', now, 'n');
    expect(reopen([done!, { ...next!, saved: now.getTime() + 1 }], 't')).toHaveLength(2);
  });
});

describe('groupTasks', () => {
  const ids = (tasks: Task[]) => tasks.map((t) => t.id).join('');
  it('sorts by day, then priority, then time', () => {
    const groups = groupTasks(
      [
        task({ id: 'a', time: 960 }), task({ id: 'b', time: 840 }), task({ id: 'c', priority: 'high' }), task({ id: 'd', date: '2026-12-19' }),
        task({ id: 'e', date: '2026-12-27' }), task({ id: 'f', date: '2026-12-28' }), task({ id: 'g', date: undefined }),
      ],
      now,
    );
    expect([groups.today, groups.week, groups.later, groups.undated].map(ids)).toEqual(['dcba', 'e', 'f', 'g']);
  });
  it('keeps a ticked task until the day is over', () => {
    const done = [task({ id: 'a', done: now.getTime() }), task({ id: 'b', done: now.getTime() - 86_400_000 })];
    expect(ids(groupTasks(done, now).today)).toBe('a');
  });
});

describe('words', () => {
  it('says when a task is due', () => {
    const due = (over: Partial<Task>) => dueText(task(over), now, true);
    expect(due({})).toBe('');
    expect(due({ time: 840, before: true })).toBe('Before 14:00');
    expect(due({ link: 'https://github.com/acme/api/pull/482' })).toBe('PR #482');
    expect(due({ date: '2026-12-23', time: 990 })).toBe('Wed 16:30');
    expect(due({ date: '2026-12-20' })).toBe('Yesterday');
    expect(due({ done: 1 })).toBe('Done');
    expect(dayText('2027-01-04', now)).toBe('4 Jan 2027');
  });
  it('says when a reminder comes, or that it has passed', () => {
    expect(reminderText(new Date(2026, 11, 21, 13, 50).getTime(), 10, now, true)).toBe('Today at 13:50, 10 minutes before');
    expect(reminderText(new Date(2026, 11, 21, 9).getTime(), 0, now, true)).toBe('Today at 09:00. This has passed.');
  });
  it('reads a link', () => {
    expect(readLink('https://github.com/acme/api/pull/482/files').detail).toBe('api #482');
    expect(readLink('https://gitlab.com/a/b/web/-/merge_requests/7').detail).toBe('web #7');
    expect(readLink('https://www.figma.com/file/x')).toMatchObject({ kind: 'page', title: 'Figma' });
  });
});

describe('task reminders', () => {
  const at = (h: number, m = 0, day = 21) => new Date(2026, 11, day, h, m).getTime();
  const due = (over: Partial<Task>, last: number, time: number) => dueReminders(taskReminders([task(over)]), last, time).length;
  it('come before the time, or from 9 without one', () => {
    expect(taskReminders([task({ time: 840, remind: 10 })])[0]!.at).toBe(at(13, 50));
    expect(taskReminders([task({ remind: 0 })])[0]!.at).toBe(at(9));
  });
  it('show late while the task is open, and never once it is ticked', () => {
    expect(due({ time: 840, remind: 0 }, at(10), at(9, 0, 22))).toBe(1);
    expect(due({ time: 840, remind: 0, done: 1 }, at(10), at(14))).toBe(0);
    expect(due({ time: 840, remind: 0, saved: at(15) }, at(10), at(16))).toBe(0);
  });
});

describe('moving between cards', () => {
  it('gives each card a day, keeping one that already fits', async () => {
    const { dateForGroup, moveToGroup } = await import('./tasks');
    expect(dateForGroup(task({ date: '2026-12-25' }), 'today', now)).toBe('2026-12-21');
    expect(dateForGroup(task(), 'week', now)).toBe('2026-12-22');
    expect(dateForGroup(task({ date: '2026-12-25' }), 'week', now)).toBe('2026-12-25');
    expect(dateForGroup(task(), 'later', now)).toBe('2026-12-28');
    expect(dateForGroup(task({ date: '2027-02-01' }), 'later', now)).toBe('2027-02-01');
    const moved = moveToGroup([task()], 't', 'undated', now, 5);
    expect(moved[0]).not.toHaveProperty('date');
    expect(moved[0]!.saved).toBe(5);
  });
});

describe('moving within a card', () => {
  const ids = (tasks: Task[]) => tasks.map((t) => t.id).join('');
  const today = [task({ id: 'a', time: 600 }), task({ id: 'b', time: 700 }), task({ id: 'c', time: 800 }), task({ id: 'd', date: '2026-12-19' })];

  it('puts a task where it is dropped, and the others keep theirs', async () => {
    const { placeTask } = await import('./tasks');
    const placed = placeTask(today, 'c', 'today', { before: 'a' }, now, 9);
    expect(ids(groupTasks(placed, now).today)).toBe('dcab');
    expect(placed.find((t) => t.id === 'c')).toMatchObject({ date: '2026-12-21', rank: 1, saved: 9 });
    // A late task keeps its day.
    expect(placeTask(today, 'd', 'today', { after: 'c' }, now).find((t) => t.id === 'd')!.date).toBe('2026-12-19');
    expect(ids(groupTasks(placeTask(today, 'd', 'today', { after: 'c' }, now), now).today)).toBe('abcd');
  });

  it('takes the day of the task it lands beside', async () => {
    const { placeTask } = await import('./tasks');
    const week = [task({ id: 'x', date: '2026-12-23' }), task({ id: 'y', date: '2026-12-25' }), task({ id: 'z', date: '2026-12-26' })];
    const placed = placeTask(week, 'z', 'week', { after: 'x' }, now);
    expect(placed.find((t) => t.id === 'z')!.date).toBe('2026-12-23');
    expect(ids(groupTasks(placed, now).week)).toBe('xzy');
    expect(placeTask(week, 'x', 'week', { before: 'z' }, now).find((t) => t.id === 'x')!.date).toBe('2026-12-25');
    expect(placeTask(week, 'z', 'week', { before: 'x' }, now).find((t) => t.id === 'z')!.date).toBe('2026-12-23');
  });

  it('brings a task from another card, and moving it on forgets its place', async () => {
    const { placeTask, moveToGroup } = await import('./tasks');
    const all = [...today, task({ id: 'u', date: undefined })];
    const placed = placeTask(all, 'u', 'today', { after: 'a' }, now);
    expect(ids(groupTasks(placed, now).today)).toBe('daubc');
    expect(placeTask(all, 'a', 'undated', {}, now).find((t) => t.id === 'a')).not.toHaveProperty('date');
    expect(moveToGroup(placed, 'u', 'week', now).find((t) => t.id === 'u')).not.toHaveProperty('rank');
  });

  it('puts a new task after the ones placed by hand', async () => {
    const { placeTask } = await import('./tasks');
    const placed = [...placeTask(today, 'c', 'today', { before: 'a' }, now), task({ id: 'n', priority: 'high' })];
    expect(ids(groupTasks(placed, now).today)).toBe('dcabn');
  });
});
