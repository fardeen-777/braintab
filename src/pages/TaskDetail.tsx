import { useNavigate, useParams } from 'react-router-dom';
import { goalIdsOfTask, useActions, useData, useDeleteTaskWithUndo, useTaskAny, useToday } from '../data/store';
import { addDays } from '../lib/dates';
import { BlurInput, DateField, Segmented, TimeField } from '../components/Fields';
import { GoalPicker } from '../components/GoalPicker';
import { BinIcon } from '../components/TaskRow';
import type { Effort } from '../lib/types';

const DURATIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 150, 180, 240, 300, 360];
const durations = (cur: number) => (DURATIONS.includes(cur) ? DURATIONS : [...DURATIONS, cur].sort((a, b) => a - b));
const lengthLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m / 60} hr`);

export function TaskDetail() {
  const { id } = useParams();
  const data = useData();
  const today = useToday();
  const navigate = useNavigate();
  const a = useActions();
  const task = useTaskAny(id);
  const binTask = useDeleteTaskWithUndo();

  if (!task) return <p className="empty">Task not found.</p>;
  const goalIds = goalIdsOfTask(data, task.id);
  const up = (patch: Parameters<typeof a.updateTask>[1]) => a.updateTask(task.id, patch);

  return (
    <div className="detail">
      <button className="back" onClick={() => navigate(-1)}>‹ Back</button>
      {task.deleted_at && (
        <div className="banner-inline">
          <strong>This task is in the bin.</strong>
          <div className="row-actions wrap tight">
            <button className="btn primary" onClick={() => a.restoreTask(task.id)}>Restore</button>
            <button
              className="btn danger"
              onClick={() => { if (confirm("Delete this task for good? This can't be undone.")) { a.purgeTasks([task.id]); navigate(-1); } }}
            >Delete forever</button>
          </div>
        </div>
      )}
      <span className="label">Task name · tap to edit</span>
      <BlurInput className="title-input" value={task.title} required onSave={(title) => up({ title })} />

      <div className="field">
        <span className="label">Effort</span>
        <Segmented<Effort>
          options={[{ value: 'S', label: 'S · small' }, { value: 'M', label: 'M · medium' }, { value: 'L', label: 'L · large' }]}
          value={task.effort}
          onChange={(effort) => up({ effort })}
        />
      </div>

      <DateField
        label="Do date (the day you plan to work on it)"
        value={task.do_date}
        onChange={(do_date) => up({ do_date })}
        quick={[{ label: 'Today', value: today }, { label: 'Tomorrow', value: addDays(today, 1) }]}
      />
      <div className="field">
        <span className="label">Time on the calendar</span>
        <div className="date-row">
          <TimeField
            value={task.start_time?.slice(0, 5) ?? null}
            onChange={(v) => {
              if (!v) return up({ start_time: null, duration_min: null });
              up({ start_time: v, duration_min: task.duration_min ?? 60, do_date: task.do_date ?? today });
            }}
          />
          {task.start_time && (
            <select
              className="auto-w"
              aria-label="Length"
              value={task.duration_min ?? 60}
              onChange={(e) => up({ duration_min: Number(e.target.value) })}
            >
              {durations(task.duration_min ?? 60).map((m) => (
                <option key={m} value={m}>{lengthLabel(m)}</option>
              ))}
            </select>
          )}
          {task.start_time && <button type="button" className="pill" onClick={() => up({ start_time: null, duration_min: null })}>Clear</button>}
        </div>
        {!task.start_time && <span className="hint">Optional. Plan it into an hour on the do date.</span>}
      </div>
            <DateField label="Deadline" value={task.deadline} onChange={(deadline) => up({ deadline })} />

      <label className="toggle-row">
        <input
          type="checkbox"
          checked={task.is_continuing}
          onChange={(e) => up({ is_continuing: e.target.checked, do_date: e.target.checked ? task.do_date ?? today : task.do_date })}
        />
        <span>
          <strong>Continuing task</strong>
          <small>Multi-day work. Stays in Current every day until done.</small>
        </span>
      </label>

      <GoalPicker
        label="Serves goals"
        selected={goalIds}
        onChange={(next) => a.setTaskGoals(task.id, goalIds, next)}
      />
      {!goalIds.length && <p className="hint">No goal linked: this is a loose task.</p>}

      <div className="field">
        <span className="label">Notes</span>
        <BlurInput multiline value={task.notes ?? ''} placeholder="Add notes…" onSave={(notes) => up({ notes: notes || null })} />
      </div>

      <div className="row-actions wrap">
        {task.status === 'done'
          ? <button className="btn" onClick={() => a.toggleTaskDone(task)}>Mark not done</button>
          : <button className="btn primary" onClick={() => a.toggleTaskDone(task)}>Mark done</button>}
        {task.status === 'dropped'
          ? <button className="btn" onClick={() => up({ status: 'open' })}>Restore</button>
          : task.status === 'open' && <button className="btn" onClick={() => up({ status: 'dropped' })}>Drop</button>}
        {!task.deleted_at && (
          <button className="btn danger icon-label" onClick={() => { binTask(task); navigate(-1); }}>
            <BinIcon size={16} /> Delete
          </button>
        )}
      </div>
    </div>
  );
}
