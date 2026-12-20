import type { AppData } from './types';
import type { JournalData } from '../data/journal';

type Row = (string | number | boolean | null | undefined)[];

const cell = (v: Row[number]): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Excel-friendly: UTF-8 with a BOM so Bangla and other scripts open correctly. */
export function toCsv(header: string[], rows: Row[]): string {
  return '\ufeff' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Stored UTC timestamps → the phone's local 'YYYY-MM-DD HH:mm'. */
export function local(ts: string | null | undefined): string {
  if (!ts) return '';
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? ts : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function download(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const goalName = (d: AppData, id: string) => d.goals.find((g) => g.id === id)?.title ?? '';

export function tasksCsv(d: AppData): string {
  const names = (taskId: string) => d.taskGoals.filter((l) => l.task_id === taskId).map((l) => goalName(d, l.goal_id)).join('; ');
  return toCsv(
    ['Title', 'Status', 'In bin', 'Effort', 'Do date', 'Start time', 'Length (min)', 'Deadline', 'Continuing', 'Carried (times)', 'Created', 'Completed', 'Goals', 'Notes'],
    d.tasks.map((t) => [t.title, t.status, t.deleted_at ? `yes (${local(t.deleted_at)})` : '', t.effort, t.do_date, t.start_time?.slice(0, 5), t.duration_min, t.deadline,
      t.is_continuing ? 'yes' : '', t.carry_count, local(t.created_at), local(t.completed_at), names(t.id), t.notes]),
  );
}

export function goalsCsv(d: AppData): string {
  return toCsv(
    ['Goal', 'Sub-goal of', 'Status', 'Why', 'Deadline', 'Created', 'Done', 'Tasks done', 'Tasks total', 'Linked ideas'],
    d.goals.map((g) => {
      const ids = new Set(d.taskGoals.filter((l) => l.goal_id === g.id).map((l) => l.task_id));
      const tasks = d.tasks.filter((t) => ids.has(t.id) && !t.deleted_at && t.status !== 'dropped');
      const ideas = d.ideaGoals.filter((l) => l.goal_id === g.id).map((l) => d.ideas.find((i) => i.id === l.idea_id)?.title ?? '').join('; ');
      return [g.title, g.parent_id ? goalName(d, g.parent_id) : '', g.status, g.why, g.deadline, local(g.created_at), local(g.done_at),
        tasks.filter((t) => t.status === 'done').length, tasks.length, ideas];
    }),
  );
}

export function ideasCsv(d: AppData): string {
  return toCsv(
    ['Idea', 'Status', 'Notes', 'Captured', 'Realized', 'Goals'],
    d.ideas.map((i) => [i.title, i.status, i.notes, local(i.created_at), local(i.realized_at),
      d.ideaGoals.filter((l) => l.idea_id === i.id).map((l) => goalName(d, l.goal_id)).join('; ')]),
  );
}

export function journalCsv(j: JournalData): string {
  return toCsv(['Date', 'Entry', 'Written at'], j.entries.map((e) => [e.entry_date, e.body, local(e.created_at)]));
}

export function savedCsv(j: JournalData): string {
  return toCsv(
    ['Title', 'Category', 'Product type', 'Sizes', 'Price', 'Store', 'Link', 'Bought', 'Bought at', 'Note', 'Saved at', 'Files'],
    j.items.map((i) => [i.title, i.category, i.product_type, (i.sizes ?? []).join(' '), i.price, i.store, i.url, i.bought ? 'yes' : '', local(i.bought_at), i.note, local(i.created_at),
      j.files.filter((f) => f.saved_id === i.id).map((f) => f.name).join('; ')]),
  );
}

/** One list of everything that happened, oldest first: when each thing was created, done, realized, bought or written. */
export function timelineCsv(d: AppData, j: JournalData): string {
  const ev: { at: string; what: string; title: string; status: string; extra: string }[] = [];
  const add = (at: string | null | undefined, what: string, title: string, status: string, extra = '') => { if (at) ev.push({ at, what, title, status, extra }); };
  d.tasks.forEach((t) => {
    add(t.created_at, 'Task created', t.title, t.status, t.do_date ? `do ${t.do_date}` : '');
    add(t.completed_at, 'Task done', t.title, t.status);
    add(t.deleted_at, 'Task binned', t.title, t.status);
  });
  d.goals.forEach((g) => { add(g.created_at, 'Goal created', g.title, g.status); add(g.done_at, 'Goal done', g.title, g.status); });
  d.ideas.forEach((i) => { add(i.created_at, 'Idea captured', i.title, i.status); add(i.realized_at, 'Idea realized', i.title, i.status); });
  j.entries.forEach((e) => add(e.created_at, 'Journal entry', e.body.slice(0, 120), '', e.entry_date));
  j.items.forEach((i) => { add(i.created_at, 'Saved item', i.title, i.category ?? ''); add(i.bought_at, 'Bought', i.title, i.category ?? ''); });
  ev.sort((a, b) => a.at.localeCompare(b.at));
  return toCsv(['When', 'What happened', 'Title', 'Status now', 'Detail'], ev.map((e) => [local(e.at), e.what, e.title, e.status, e.extra]));
}
