import { useData, useToday } from '../data/store';
import { compareCompleted, compareTasks, viewOf } from '../lib/views';
import { TaskList } from '../components/TaskRow';
import { appToday, formatDay } from '../lib/dates';

/** Round 1 version: overdue, planned and done-today tasks. Carry forward, routines and banners arrive in Round 2. */
export function Today() {
  const { tasks, profile } = useData();
  const today = useToday();
  const dayStart = profile?.day_start_hour ?? 4;
  const overdue = tasks.filter((t) => viewOf(t, today) === 'overdue').sort(compareTasks);
  const current = tasks.filter((t) => viewOf(t, today) === 'current').sort(compareTasks);
  const done = tasks
    .filter((t) => t.status === 'done' && t.completed_at && appToday(dayStart, new Date(t.completed_at)) === today)
    .sort(compareCompleted);

  return (
    <div>
      <h1 className="page-title">Today <small>{formatDay(today)}</small></h1>
      {overdue.length > 0 && (
        <section>
          <h2 className="section-title bad">Overdue · {overdue.length}</h2>
          <TaskList tasks={overdue} />
        </section>
      )}
      <section>
        <h2 className="section-title">Planned · {current.length}</h2>
        <TaskList tasks={current} empty={done.length ? 'All done for today.' : 'Nothing planned. Tap + to add a task.'} />
      </section>
      {done.length > 0 && (
        <section>
          <h2 className="section-title good">Done today · {done.length}</h2>
          <TaskList tasks={done} />
        </section>
      )}
    </div>
  );
}
