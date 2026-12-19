import { Link } from 'react-router-dom';
import { useActions, useData, useToday } from '../data/store';
import { daysBetween, relativeDay } from '../lib/dates';
import type { Task } from '../lib/types';

export function TaskRow({ task, hideGoal }: { task: Task; hideGoal?: boolean }) {
  const { toggleTaskDone } = useActions();
  const data = useData();
  const today = useToday();
  const done = task.status === 'done';

  const goalNames = data.taskGoals
    .filter((l) => l.task_id === task.id)
    .map((l) => data.goals.find((g) => g.id === l.goal_id)?.title)
    .filter(Boolean) as string[];

  const meta: { text: string; tone?: 'warn' | 'bad' | 'quiet' }[] = [];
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
    </div>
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
