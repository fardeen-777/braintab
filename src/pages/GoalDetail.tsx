import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ideasOfGoal, subGoals, tasksOfGoal, useActions, useData, useToday } from '../data/store';
import { compareCompleted, compareTasks } from '../lib/views';
import { BlurInput, DateField } from '../components/Fields';
import { TaskList } from '../components/TaskRow';
import { GOAL_STATUSES, type GoalStatus } from '../lib/types';
import { goalStats, isStalled } from './Goals';

export function GoalDetail() {
  const { id } = useParams();
  const d = useData();
  const today = useToday();
  const a = useActions();
  const navigate = useNavigate();
  const [newTask, setNewTask] = useState('');
  const [newSub, setNewSub] = useState('');
  const goal = d.goals.find((g) => g.id === id);
  if (!goal) return <p className="empty">Goal not found.</p>;

  const subs = subGoals(d, goal.id);
  const parent = goal.parent_id ? d.goals.find((g) => g.id === goal.parent_id) : null;
  const tasks = tasksOfGoal(d, goal.id);
  const openTasks = tasks.filter((t) => t.status === 'open').sort(compareTasks);
  const doneTasks = tasks.filter((t) => t.status === 'done').sort(compareCompleted);
  const ideas = ideasOfGoal(d, goal.id);
  const stats = goalStats(d, goal);
  // A goal can become a sub-goal only if it has no sub-goals itself; parents must be top-level.
  const parentOptions = subs.length ? [] : d.goals.filter((g) => !g.parent_id && g.id !== goal.id);

  const addTask = () => {
    if (!newTask.trim()) return;
    a.addTask(newTask.trim(), { goalIds: [goal.id], do_date: today });
    setNewTask('');
  };
  const addSub = () => {
    if (!newSub.trim()) return;
    a.addGoal(newSub.trim(), { parentId: goal.id });
    setNewSub('');
  };

  return (
    <div className="detail">
      <button className="back" onClick={() => navigate(-1)}>‹ Back</button>
      {parent && <Link to={`/goal/${parent.id}`} className="crumb">↰ Sub-goal of {parent.title}</Link>}
      <span className="label">Name · tap to edit</span>
      <BlurInput className="title-input" value={goal.title} required onSave={(title) => a.updateGoal(goal.id, { title })} />
      <div className="card-meta">
        <span>{stats.done}/{stats.total} tasks done{subs.length ? ' (incl. sub-goals)' : ''}</span>
        {isStalled(d, goal) && <span className="flag">stalled · add a task</span>}
      </div>

      <div className="field">
        <span className="label">Why it matters</span>
        <BlurInput multiline value={goal.why ?? ''} placeholder="The reason behind this goal…" onSave={(why) => a.updateGoal(goal.id, { why: why || null })} />
      </div>

      <div className="two-col">
        <div className="field">
          <span className="label">Status</span>
          <select value={goal.status} onChange={(e) => a.updateGoal(goal.id, { status: e.target.value as GoalStatus })}>
            {GOAL_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="field">
          <span className="label">Parent goal</span>
          {subs.length ? (
            <span className="muted small">Has sub-goals, so it stays top-level</span>
          ) : (
            <select value={goal.parent_id ?? ''} onChange={(e) => a.updateGoal(goal.id, { parent_id: e.target.value || null })}>
              <option value="">None (top-level)</option>
              {parentOptions.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          )}
        </div>
      </div>
      <DateField label="Deadline" value={goal.deadline} onChange={(deadline) => a.updateGoal(goal.id, { deadline })} />

      <div className="field">
        <span className="label">Serves ideas</span>
        <div className="chips">
          {ideas.length
            ? ideas.map((i) => <Link key={i.id} to={`/idea/${i.id}`} className="chip">{i.title}</Link>)
            : <span className="muted">No ideas linked. Link from an idea's page.</span>}
        </div>
      </div>

      {!goal.parent_id && (
        <section>
          <h2 className="section-title">Sub-goals · {subs.length}</h2>
          <div className="list">
            {subs.map((s) => (
              <Link key={s.id} to={`/goal/${s.id}`} className="sub-row boxed">
                <span>{s.title}</span>
                <span className="muted">
                  {s.status !== 'active' ? s.status : isStalled(d, s) ? <span className="flag">stalled</span> : `${goalStats(d, s).done}/${goalStats(d, s).total}`}
                </span>
              </Link>
            ))}
          </div>
          <div className="inline-add">
            <input placeholder="Add a sub-goal…" value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSub()} />
            <button className="btn" onClick={addSub} disabled={!newSub.trim()}>Add</button>
          </div>
        </section>
      )}

      <section>
        <h2 className="section-title">Tasks · {openTasks.length} open</h2>
        <div className="inline-add">
          <input placeholder="Add a task for today…" value={newTask} onChange={(e) => setNewTask(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTask()} />
          <button className="btn" onClick={addTask} disabled={!newTask.trim()}>Add</button>
        </div>
        <TaskList tasks={openTasks} hideGoal empty="No open tasks." />
        {doneTasks.length > 0 && (
          <>
            <h3 className="section-title small">Done · {doneTasks.length}</h3>
            <TaskList tasks={doneTasks} hideGoal />
          </>
        )}
      </section>

      <div className="row-actions">
        <button
          className="btn danger"
          onClick={() => {
            const msg = subs.length
              ? `Delete this goal and its ${subs.length} sub-goal(s)? Tasks are kept but unlinked.`
              : 'Delete this goal? Tasks are kept but unlinked.';
            if (confirm(msg)) { a.deleteGoal(goal.id); navigate('/goals'); }
          }}
        >Delete goal</button>
      </div>
    </div>
  );
}
