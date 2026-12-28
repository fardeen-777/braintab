import { addDays, appToday } from './dates';
import { weekOf } from './calendar';
import type { Task } from './types';

export type Period = 'day' | 'week' | 'month';
export type Outcome = 'onTime' | 'late' | 'missed' | 'pending';

/** The day a task is aimed at: its do date, else its deadline. Tasks with neither aren't "assigned". */
export const assignedDay = (t: Task): string | null => t.do_date ?? t.deadline;

/** The day it has to be finished by: the deadline if there is one, else the do date. */
const dueDay = (t: Task): string | null => t.deadline ?? t.do_date;

/** done on/before its due day → onTime; done after → late; still open and past due → missed; otherwise pending. */
export function outcomeOf(t: Task, today: string, dayStartHour = 4): Outcome | null {
  if (t.deleted_at || t.status === 'dropped') return null;
  const due = dueDay(t);
  if (!due || !assignedDay(t)) return null;
  if (t.status === 'done') {
    if (!t.completed_at) return null;
    return appToday(dayStartHour, new Date(t.completed_at)) <= due ? 'onTime' : 'late';
  }
  return due < today ? 'missed' : 'pending';
}

/** First day of the bucket (day, week or month) that contains `iso`. */
export function bucketStart(period: Period, iso: string, weekStart = 6): string {
  if (period === 'day') return iso;
  if (period === 'week') return weekOf(iso, weekStart)[0];
  return `${iso.slice(0, 7)}-01`;
}

export interface Stats { total: number; onTime: number; late: number; missed: number; pending: number; rate: number | null }

export function statsFor(tasks: Task[], period: Period, start: string, today: string, dayStartHour = 4, weekStart = 6): Stats {
  const s: Stats = { total: 0, onTime: 0, late: 0, missed: 0, pending: 0, rate: null };
  tasks.forEach((t) => {
    const a = assignedDay(t);
    if (!a || bucketStart(period, a, weekStart) !== start) return;
    const o = outcomeOf(t, today, dayStartHour);
    if (!o) return;
    s.total++; s[o]++;
  });
  const settled = s.onTime + s.late + s.missed; // tasks still waiting for their day don't count against you
  s.rate = settled ? Math.round((s.onTime / settled) * 100) : null;
  return s;
}

/** Bucket start days, oldest → newest, ending with the current one. */
export function recentBuckets(period: Period, today: string, count: number, weekStart = 6): string[] {
  const out: string[] = [];
  let cur = bucketStart(period, today, weekStart);
  for (let i = 0; i < count; i++) {
    out.unshift(cur);
    if (period === 'day') cur = addDays(cur, -1);
    else if (period === 'week') cur = addDays(cur, -7);
    else { const [y, m] = cur.split('-').map(Number); cur = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`; }
  }
  return out;
}
