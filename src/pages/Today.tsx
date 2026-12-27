import { useState } from 'react';
import { useData, useToday } from '../data/store';
import { compareCompleted, compareTasks, viewOf } from '../lib/views';
import { TaskList } from '../components/TaskRow';
import { appToday, formatDay, relativeDay } from '../lib/dates';
import type { Task } from '../lib/types';

const KEY = 'braintab-today-view';
const loadView = (): 'list' | 'timeline' => { try { return localStorage.getItem(KEY) === 'timeline' ? 'timeline' : 'list'; } catch { return 'list'; } };

/** Round 1 version: overdue, planned and done-today tasks. Carry forward, routines and banners arrive in Round 2. */
export function Today() {
  const { tasks, profile } = useData();
  const today = useToday();
  const dayStart = profile?.day_start_hour ?? 4;
  const overdue = tasks.filter((t) => viewOf(t, today) === 'overdue').sort(compareTasks);
  const current = tasks.filter((t) => viewOf(t, today) === 'current').sort(compareTasks);
  const [view, setViewState] = useState<'list' | 'timeline'>(loadView);
  const setView = (v: 'list' | 'timeline') => { setViewState(v); try { localStorage.setItem(KEY, v); } catch { /* private mode */ } };
  // Timeline: open tasks from today to a week ahead, day by day, timed ones in clock order.
  const pending = tasks.filter((t) => viewOf(t, today) === 'pending');
  const byDay = new Map<string, Task[]>();
  [...current, ...pending].forEach((t) => {
    const day = t.do_date && t.do_date > today ? t.do_date : today;
    byDay.set(day, [...(byDay.get(day) ?? []), t]);
  });
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, list]) => [d, [...list].sort(compareTasks)] as const);
  const done = tasks
    .filter((t) => t.status === 'done' && t.completed_at && appToday(dayStart, new Date(t.completed_at)) === today)
    .sort(compareCompleted);

  return (
    <div>
      <h1 className="page-title">Today <small>{formatDay(today)}</small></h1>
      <div className="segmented small" style={{ marginBottom: 14 }}>
        <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>List</button>
        <button className={view === 'timeline' ? 'on' : ''} onClick={() => setView('timeline')}>Timeline</button>
      </div>
      {overdue.length > 0 && (
        <section>
          <h2 className="section-title bad">Overdue · {overdue.length}</h2>
          <TaskList tasks={overdue} />
        </section>
      )}
      {view === 'list' ? (
        <section>
          <h2 className="section-title">Planned · {current.length}</h2>
          <TaskList tasks={current} empty={done.length ? 'All done for today.' : 'Nothing planned. Tap + to add a task.'} />
        </section>
      ) : (
        <>
          {!days.some(([d]) => d === today) && (
            <section>
              <h2 className="section-title">Today</h2>
              <TaskList tasks={[]} empty={done.length ? 'All done for today.' : 'Nothing planned. Tap + to add a task.'} />
            </section>
          )}
          {days.map(([d, list]) => (
            <section key={d}>
              <h2 className="section-title">{d === today ? 'Today' : relativeDay(d, today)} · {list.length}</h2>
              <TaskList tasks={list} />
            </section>
          ))}
        </>
      )}
      {done.length > 0 && (
        <section>
          <h2 className="section-title good">Done today · {done.length}</h2>
          <TaskList tasks={done} />
        </section>
      )}
    </div>
  );
}
