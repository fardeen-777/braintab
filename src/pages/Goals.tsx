import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ideas } from './Ideas';
import { RenameSheet } from '../components/Fields';
import { subGoals, tasksOfGoal, useActions, useData, useToday } from '../data/store';
import { relativeDay } from '../lib/dates';
import type { AppData, Goal } from '../lib/types';

/** Done/total open-or-done tasks for a goal and its sub-goals (dropped tasks left out). */
export function goalStats(d: AppData, goal: Goal) {
  const ids = [goal.id, ...subGoals(d, goal.id).map((s) => s.id)];
  const tasks = new Map<string, AppData['tasks'][number]>();
  ids.forEach((id) => tasksOfGoal(d, id).forEach((t) => tasks.set(t.id, t)));
  const live = [...tasks.values()].filter((t) => t.status !== 'dropped');
  return { done: live.filter((t) => t.status === 'done').length, total: live.length };
}

export function isStalled(d: AppData, goal: Goal) {
  return goal.status === 'active' && goalStats(d, goal).total === 0;
}

function GoalCard({ goal }: { goal: Goal }) {
  const d = useData();
  const { updateGoal } = useActions();
  const [renaming, setRenaming] = useState(false);
  const today = useToday();
  const subs = subGoals(d, goal.id);
  const s = goalStats(d, goal);
  return (
    <div className="card has-edit">
      <button className="card-edit" aria-label={`Edit "${goal.title}"`} title="Edit name" onClick={() => setRenaming(true)}>✎</button>
      {renaming && <RenameSheet title={goal.title} onSave={(title) => updateGoal(goal.id, { title })} onClose={() => setRenaming(false)} />}
      <Link to={`/goal/${goal.id}`} className="card-main">
        <div className="card-title">{goal.title}</div>
        <div className="card-meta">
          {s.total ? <span>{s.done}/{s.total} tasks</span> : null}
          {goal.deadline && <span className={goal.deadline < today && goal.status === 'active' ? 'meta-bad' : ''}>due {relativeDay(goal.deadline, today)}</span>}
          {goal.status !== 'active' && <span className="meta-quiet">{goal.status}</span>}
          {isStalled(d, goal) && <span className="flag">stalled · no tasks</span>}
        </div>
      </Link>
      {subs.length > 0 && (
        <div className="subs">
          {subs.map((sg) => {
            const ss = goalStats(d, sg);
            return (
              <Link key={sg.id} to={`/goal/${sg.id}`} className="sub-row">
                <span>↳ {sg.title}</span>
                <span className="muted">
                  {sg.status !== 'active' ? sg.status : ss.total ? `${ss.done}/${ss.total}` : <span className="flag">stalled</span>}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Goals() {
  const [params, setParams] = useSearchParams();
  const view = params.get('v') === 'ideas' ? 'ideas' : 'goals';
  const d = useData();
  const { addGoal } = useActions();
  const [showClosed, setShowClosed] = useState(false);
  const [title, setTitle] = useState('');
  const tops = d.goals.filter((g) => !g.parent_id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const open = tops.filter((g) => g.status === 'active' || g.status === 'paused');
  const closed = tops.filter((g) => g.status === 'done' || g.status === 'dropped');

  const add = () => {
    if (!title.trim()) return;
    addGoal(title.trim());
    setTitle('');
  };

  return (
    <div>
      <h1 className="page-title">{view === 'ideas' ? 'Ideas' : 'Goals'}</h1>
      <div className="segmented" style={{ marginBottom: 14 }}>
        <button className={view === 'goals' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>Goals</button>
        <button className={view === 'ideas' ? 'on' : ''} onClick={() => setParams({ v: 'ideas' }, { replace: true })}>Ideas</button>
      </div>
      {view === 'ideas' ? <Ideas embedded /> : <>
      <div className="inline-add">
        <input placeholder="New goal…" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn primary" onClick={add} disabled={!title.trim()}>Add</button>
      </div>
      {!open.length && <p className="empty">No active goals. Add one above, or promote an idea.</p>}
      <div className="cards">{open.map((g) => <GoalCard key={g.id} goal={g} />)}</div>
      {closed.length > 0 && (
        <>
          <button className="link-btn section-toggle" onClick={() => setShowClosed(!showClosed)}>
            {showClosed ? 'Hide' : 'Show'} done and dropped ({closed.length})
          </button>
          {showClosed && <div className="cards">{closed.map((g) => <GoalCard key={g.id} goal={g} />)}</div>}
        </>
      )}
      </>}
    </div>
  );
}
