import type { Task } from './types';

export const DEFAULT_DURATION = 60;

/** '09:30:00' or '09:30' → minutes after midnight. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** minutes after midnight → '09:30' */
export function fromMinutes(min: number): string {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** '09:30' → '9:30 AM' */
export function formatTime(time: string): string {
  const min = toMinutes(time);
  const h = Math.floor(min / 60), m = min % 60;
  const ampm = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${ampm}` : `${h12} ${ampm}`;
}

/** '9 AM–10:30 AM' for a task with a time; null otherwise. */
export function timeRange(task: Pick<Task, 'start_time' | 'duration_min'>): string | null {
  if (!task.start_time) return null;
  const start = toMinutes(task.start_time);
  const end = start + (task.duration_min ?? DEFAULT_DURATION);
  return `${formatTime(fromMinutes(start))}–${formatTime(fromMinutes(Math.min(end, 24 * 60 - 1)))}`;
}

export interface Block {
  task: Task;
  start: number; // minutes
  end: number;
  col: number;   // column within its overlap group
  cols: number;  // number of columns in its overlap group
}

/**
 * Lays out timed tasks for one day. Overlapping tasks sit side by side:
 * each group of overlapping tasks shares the width equally.
 */
export function layoutDay(tasks: Task[]): Block[] {
  const items = tasks
    .filter((t) => t.start_time)
    .map((t) => {
      const start = toMinutes(t.start_time!);
      return { task: t, start, end: Math.min(start + (t.duration_min ?? DEFAULT_DURATION), 24 * 60), col: 0, cols: 1 };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const out: Block[] = [];
  let group: Block[] = [];
  let groupEnd = -1;
  const flush = () => {
    const cols = Math.max(1, ...group.map((b) => b.col + 1));
    group.forEach((b) => { b.cols = cols; out.push(b); });
    group = [];
  };
  for (const b of items) {
    if (b.start >= groupEnd && group.length) flush();
    // first column whose last block has ended
    const used = new Set(group.filter((g) => g.end > b.start).map((g) => g.col));
    let col = 0;
    while (used.has(col)) col++;
    b.col = col;
    group.push(b);
    groupEnd = Math.max(groupEnd, b.end);
  }
  if (group.length) flush();
  return out;
}

/** The 7 days of the week (Saturday first) that contain `iso`. */
export function weekOf(iso: string, weekStart = 6): string[] {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const back = (date.getDay() - weekStart + 7) % 7;
  date.setDate(date.getDate() - back);
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(date);
    x.setDate(date.getDate() + i);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  });
}
