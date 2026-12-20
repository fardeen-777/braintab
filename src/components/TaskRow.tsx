import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RenameSheet } from './Fields';
import { useActions, useData, useDeleteTaskWithUndo, useToday } from '../data/store';
import { daysBetween, relativeDay } from '../lib/dates';
import type { Task } from '../lib/types';
import { timeRange } from '../lib/calendar';

export function TaskRow({ task, hideGoal }: { task: Task; hideGoal?: boolean }) {
  const { toggleTaskDone, updateTask } = useActions();
  const [renaming, setRenaming] = useState(false);
  const binTask = useDeleteTaskWithUndo();
  const data = useData();
  const today = useToday();
  const done = task.status === 'done';

  const goalNames = data.taskGoals
    .filter((l) => l.task_id === task.id)
    .map((l) => data.goals.find((g) => g.id === l.goal_id)?.title)
    .filter(Boolean) as string[];

  const meta: { text: string; tone?: 'warn' | 'bad' | 'quiet' | 'time' }[] = [];
  const range = timeRange(task);
  if (range && !done) meta.push({ text: `⏱ ${range}`, tone: 'time' });
  if (task.is_continuing && task.do_date && task.do_date <= today) {
    meta.push({ text: `day ${daysBetween(task.do_date, today) + 1}` });
  } else if (task.do_date && !done && task.do_date !== today) {
    meta.push({ text: relativeDay(task.do_date, today), tone: task.do_date < today ? 'warn' : undefined });
  }
  if (task.deadline && !done) {
    meta.push({ text: `due ${relativeDay(task.deadline, today)}`, tone: task.deadline < today ? 'bad' : undefined });
  }
  if (task.carry_count > 0 && !done) meta.push({ text: `↻ carried ×${task.carry_count}`, tone: 'warn' });
  if (task.status === 'dropped') meta.push({ text: 'dropped', tone: 'quiet' });
  if (!hideGoal) {
    if (goalNames.length) meta.push({ text: goalNames.length > 1 ? `${goalNames[0]} +${goalNames.length - 1}` : goalNames[0], tone: 'quiet' });
    else meta.push({ text: 'loose', tone: 'quiet' });
  }

  return (
    <div className={`task-row ${done ? 'is-done' : ''}`}>
      <button
        className={`check ${done ? 'checked' : ''}`}
        aria-label={done ? 'Mark not done' : 'Mark done'}
        onClick={() => toggleTaskDone(task)}
        disabled={task.status === 'dropped'}
      >
        {done ? '✓' : ''}
      </button>
      <Link to={`/task/${task.id}`} className="task-body">
        <span className="task-title">{task.title}</span>
        <span className="task-meta">
          <span className={`effort effort-${task.effort}`}>{task.effort}</span>
          {meta.map((m, i) => (
            <span key={i} className={m.tone ? `meta-${m.tone}` : undefined}>{m.text}</span>
          ))}
        </span>
      </Link>
      <button className="row-bin" aria-label={`Edit "${task.title}"`} title="Edit name" onClick={() => setRenaming(true)}>✎</button>
      <button className="row-bin" aria-label={`Delete "${task.title}"`} title="Move to bin" onClick={() => binTask(task)}>
        <BinIcon />
      </button>
      {renaming && <RenameSheet title={task.title} onSave={(title) => updateTask(task.id, { title })} onClose={() => setRenaming(false)} />}
    </div>
  );
}

export function BinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" aria-hidden>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
    </svg>
  );
}

export function TaskList({ tasks, empty, hideGoal }: { tasks: Task[]; empty?: string; hideGoal?: boolean }) {
  if (!tasks.length) return <p className="empty">{empty ?? 'Nothing here.'}</p>;
  return (
    <div className="list">
      {tasks.map((t) => <TaskRow key={t.id} task={t} hideGoal={hideGoal} />)}
    </div>
  );
}
