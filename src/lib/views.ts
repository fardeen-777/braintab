import { addDays } from './dates';
import type { Task } from './types';

export type TaskView = 'overdue' | 'current' | 'pending' | 'future' | 'completed';

export const VIEW_TABS: { key: TaskView | 'all'; label: string }[] = [
  { key: 'current', label: 'Current' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'pending', label: 'Pending' },
  { key: 'future', label: 'Future' },
  { key: 'completed', label: 'Completed' },
  { key: 'all', label: 'All' },
];

/**
 * Puts each task in exactly one view. First match wins:
 * Overdue > Current > Pending > Future. Dropped tasks get no view (they show in All only).
 */
export function viewOf(task: Task, today: string): TaskView | null {
  if (task.status === 'done') return 'completed';
  if (task.status === 'dropped') return null;
  if (task.deadline && task.deadline < today) return 'overdue';
  if (task.is_continuing || (task.do_date && task.do_date <= today)) return 'current';
  if (task.do_date && task.do_date <= addDays(today, 7)) return 'pending';
  return 'future';
}

/** Sort order inside a view: earliest do date first, then earliest deadline, then newest. */
export function compareTasks(a: Task, b: Task): number {
  const ad = a.do_date ?? a.deadline ?? '9999';
  const bd = b.do_date ?? b.deadline ?? '9999';
  if (ad !== bd) return ad < bd ? -1 : 1;
  // Timed tasks first, in time order
  const at = a.start_time ?? '99', bt = b.start_time ?? '99';
  if (at !== bt) return at < bt ? -1 : 1;
  return a.created_at < b.created_at ? 1 : -1;
}

export function compareCompleted(a: Task, b: Task): number {
  return (a.completed_at ?? '') < (b.completed_at ?? '') ? 1 : -1;
}
