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
const kv = (pairs: [string, Row[number]][]) => pairs.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}=${v}`).join('; ');

const README = 'One row per record. type = GOAL, IDEA, TASK, JOURNAL or SAVED. "linked" = parent goal (GOAL), goals served (TASK, IDEA). ' +
  'created/closed are local date-times; closed = when a task/goal was completed or an idea realized or an item bought. ' +
  'details holds extra fields as key=value pairs. Statuses: tasks open/done/dropped; goals active/paused/done/dropped; ideas spark/exploring/active/realized/parked/dropped.';

/** Everything in one file, condensed, so it can be handed to another assistant to pick up where things were left off. */
export function everythingCsv(d: AppData, j: JournalData, version: string): string {
  const rows: Row[] = [];
  rows.push(['META', 'BrainTab export', '', '', local(new Date().toISOString()), '', '', '', `app_version=${version}`, README]);

  const goals = [...d.goals].sort((a, b) => (a.parent_id ? 1 : 0) - (b.parent_id ? 1 : 0) || a.created_at.localeCompare(b.created_at));
  goals.forEach((g) => {
    const ids = new Set(d.taskGoals.filter((l) => l.goal_id === g.id).map((l) => l.task_id));
    const t = d.tasks.filter((x) => ids.has(x.id) && !x.deleted_at && x.status !== 'dropped');
    const ideas = d.ideaGoals.filter((l) => l.goal_id === g.id).map((l) => d.ideas.find((i) => i.id === l.idea_id)?.title ?? '').filter(Boolean).join(' | ');
    rows.push(['GOAL', g.title, g.status, g.parent_id ? goalName(d, g.parent_id) : '', local(g.created_at), local(g.done_at), '', g.deadline,
      kv([['tasks_done', `${t.filter((x) => x.status === 'done').length}/${t.length}`], ['from_ideas', ideas]]), g.why]);
  });

  d.ideas.forEach((i) => rows.push(['IDEA', i.title, i.status,
    d.ideaGoals.filter((l) => l.idea_id === i.id).map((l) => goalName(d, l.goal_id)).filter(Boolean).join(' | '),
    local(i.created_at), local(i.realized_at), '', '', '', i.notes]));

  d.tasks.forEach((t) => rows.push(['TASK', t.title, t.status,
    d.taskGoals.filter((l) => l.task_id === t.id).map((l) => goalName(d, l.goal_id)).filter(Boolean).join(' | '),
    local(t.created_at), local(t.completed_at), t.do_date, t.deadline,
    kv([['effort', t.effort], ['start', t.start_time?.slice(0, 5)], ['minutes', t.duration_min], ['continuing', t.is_continuing ? 'yes' : ''],
      ['carried', t.carry_count || ''], ['in_bin', t.deleted_at ? local(t.deleted_at) : '']]), t.notes]));

  j.entries.forEach((e) => rows.push(['JOURNAL', '', '', '', local(e.created_at), '', e.entry_date, '', '', e.body]));

  j.items.forEach((i) => rows.push(['SAVED', i.title, i.bought ? 'bought' : 'saved', '', local(i.created_at), local(i.bought_at), '', '',
    kv([['category', i.category], ['product_type', i.product_type], ['sizes', (i.sizes ?? []).join('/')], ['price', i.price], ['store', i.store], ['link', i.url],
      ['files', j.files.filter((f) => f.saved_id === i.id).map((f) => f.name).join(' | ')]]), i.note]));

  return toCsv(['type', 'title', 'status', 'linked', 'created', 'closed', 'do_date', 'deadline', 'details', 'notes'], rows);
}
