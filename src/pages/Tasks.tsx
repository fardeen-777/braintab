import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useData, useToday } from '../data/store';
import { compareCompleted, compareTasks, VIEW_TABS, viewOf, type TaskView } from '../lib/views';
import { TaskList } from '../components/TaskRow';
import type { TaskStatus } from '../lib/types';

const EMPTY_TEXT: Record<TaskView | 'all', string> = {
  current: 'Nothing for today. Add a task with +.',
  overdue: 'No overdue tasks.',
  pending: 'Nothing planned for the next 7 days.',
  future: 'Nothing further out.',
  completed: 'No completed tasks yet.',
  all: 'No tasks match.',
};

export function Tasks() {
  const data = useData();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const view = (params.get('view') as TaskView | 'all') ?? 'current';
  const goalFilter = params.get('goal') ?? 'any';
  const statusFilter = (params.get('status') ?? 'open') as TaskStatus | 'any';

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    p.set(k, v);
    setParams(p, { replace: true });
  };

  const byView = useMemo(() => {
    const groups: Record<TaskView, typeof data.tasks> = { overdue: [], current: [], pending: [], future: [], completed: [] };
    for (const t of data.tasks) {
      const v = viewOf(t, today);
      if (v) groups[v].push(t);
    }
    (Object.keys(groups) as TaskView[]).forEach((k) => groups[k].sort(k === 'completed' ? compareCompleted : compareTasks));
    return groups;
  }, [data.tasks, today]);

  const list = useMemo(() => {
    if (view !== 'all') return byView[view];
    const linked = new Set(data.taskGoals.map((l) => l.task_id));
    return data.tasks
      .filter((t) => statusFilter === 'any' || t.status === statusFilter)
      .filter((t) => {
        if (goalFilter === 'any') return true;
        if (goalFilter === 'loose') return !linked.has(t.id);
        return data.taskGoals.some((l) => l.task_id === t.id && l.goal_id === goalFilter);
      })
      .sort(compareTasks);
  }, [view, byView, data, goalFilter, statusFilter]);

  return (
    <div>
      <h1 className="page-title">Tasks</h1>
      <div className="pills scroll">
        {VIEW_TABS.map((v) => (
          <button key={v.key} className={`pill ${view === v.key ? 'on' : ''} ${v.key === 'overdue' && byView.overdue.length ? 'alert' : ''}`} onClick={() => set('view', v.key)}>
            {v.label}
            {v.key !== 'all' && v.key !== 'completed' && <span className="count">{byView[v.key].length}</span>}
          </button>
        ))}
      </div>
      {view === 'all' && (
        <div className="filters">
          <select value={goalFilter} onChange={(e) => set('goal', e.target.value)} aria-label="Filter by goal">
            <option value="any">All goals</option>
            <option value="loose">Loose tasks (no goal)</option>
            {data.goals.map((g) => <option key={g.id} value={g.id}>{g.parent_id ? '  ↳ ' : ''}{g.title}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => set('status', e.target.value)} aria-label="Filter by status">
            <option value="open">Open</option>
            <option value="done">Done</option>
            <option value="dropped">Dropped</option>
            <option value="any">Any status</option>
          </select>
        </div>
      )}
      <TaskList tasks={list} empty={EMPTY_TEXT[view]} />
    </div>
  );
}
