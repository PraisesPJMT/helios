import { calendarOptions } from './calendar';
import type { ShortcutId } from './shortcuts';
import { createStore } from './store';

/**
 * Which tools are on. A tool that is off leaves the rail, the dock, the palette and the shortcuts;
 * what it holds is kept. The calendar's own switch is "On Home" in its options.
 */
export const toolStore = createStore('helios:tools', { notes: true, ideas: true, tasks: true, timer: true, desk: true });

export type Tool = 'calendar' | keyof ReturnType<typeof toolStore.get>;
export type ToolsOn = Record<Tool, boolean>;

const read = (tools: ReturnType<typeof toolStore.get>, home: string): ToolsOn => ({ ...tools, calendar: home !== 'off' });

export const toolsOn = () => read(toolStore.get(), calendarOptions.get().home);

export function useToolsOn(): ToolsOn {
  const tools = toolStore.use();
  const { home } = calendarOptions.use();
  return read(tools, home);
}

/** The tool a page belongs to, by its address. */
export function toolOfPath(path: string): Tool | undefined {
  const first = path.split(/[?#]/)[0]!.split('/')[1];
  return (['calendar', 'notes', 'ideas', 'tasks', 'timer', 'desk'] as const).find((t) => t === first);
}

/** The tool a shortcut needs. */
export const SHORTCUT_TOOL: Partial<Record<ShortcutId, Tool>> = {
  calendar: 'calendar',
  notes: 'notes',
  newNote: 'notes',
  ideas: 'ideas',
  tasks: 'tasks',
  newTask: 'tasks',
  timer: 'timer',
  focus: 'timer',
  desk: 'desk',
};

export const shortcutOn = (id: ShortcutId, on: ToolsOn) => {
  const tool = SHORTCUT_TOOL[id];
  return !tool || on[tool];
};
