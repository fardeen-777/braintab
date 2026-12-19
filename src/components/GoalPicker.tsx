import { useState } from 'react';
import { useData } from '../data/store';

/** Checklist of goals (sub-goals indented under their parent). Done and dropped goals are hidden unless already linked. */
export function GoalPicker({
  selected, onChange, label = 'Goals',
}: { selected: string[]; onChange: (next: string[]) => void; label?: string }) {
  const { goals } = useData();
  const [open, setOpen] = useState(false);

  const visible = (id: string, status: string) => selected.includes(id) || status === 'active' || status === 'paused';
  const tops = goals.filter((g) => !g.parent_id).sort((a, b) => a.title.localeCompare(b.title));
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  const names = selected.map((id) => goals.find((g) => g.id === id)?.title).filter(Boolean);

  return (
    <div className="field">
      <div className="field-head">
        <span className="label">{label}</span>
        <button type="button" className="link-btn" onClick={() => setOpen(!open)}>{open ? 'Done' : 'Edit'}</button>
      </div>
      {!open && (
        <div className="chips">
          {names.length ? names.map((n) => <span key={n} className="chip">{n}</span>) : <span className="muted">None linked</span>}
        </div>
      )}
      {open && (
        <div className="picker">
          {!tops.length && <p className="muted">No goals yet. Create one in the Goals tab.</p>}
          {tops.filter((g) => visible(g.id, g.status) || goals.some((s) => s.parent_id === g.id && visible(s.id, s.status))).map((g) => (
            <div key={g.id}>
              <label className="pick-row">
                <input type="checkbox" checked={selected.includes(g.id)} onChange={() => toggle(g.id)} />
                <span>{g.title}</span>
              </label>
              {goals.filter((s) => s.parent_id === g.id && visible(s.id, s.status)).map((s) => (
                <label key={s.id} className="pick-row sub">
                  <input type="checkbox" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} />
                  <span>{s.title}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
