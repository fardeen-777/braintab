import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useActions, useToday } from '../data/store';
import { addDays, relativeDay } from '../lib/dates';
import { formatTime } from '../lib/calendar';
import { useToast } from './Toast';

type Kind = 'task' | 'idea' | 'goal';
type When = 'today' | 'tomorrow' | 'none';

/** Fast capture: type, Enter, done. Details can be added after from the item's own screen. */
export function QuickAdd({
  onClose, defaultKind = 'task', at,
}: { onClose: () => void; defaultKind?: Kind; at?: { date: string; time: string } }) {
  const [kind, setKind] = useState<Kind>(at ? 'task' : defaultKind);
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<When>('today');
  const input = useRef<HTMLInputElement>(null);
  const actions = useActions();
  const today = useToday();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => input.current?.focus(), [kind]);

  const save = (openAfter: boolean) => {
    const t = title.trim();
    if (!t) return;
    let path = '';
    if (kind === 'task') {
      const do_date = at ? at.date : when === 'today' ? today : when === 'tomorrow' ? addDays(today, 1) : null;
      path = `/task/${actions.addTask(t, { do_date, start_time: at?.time ?? null })}`;
    } else if (kind === 'idea') {
      path = `/idea/${actions.addIdea(t)}`;
    } else {
      path = `/goal/${actions.addGoal(t)}`;
    }
    if (openAfter) {
      onClose();
      navigate(path);
    } else {
      toast(`${kind[0].toUpperCase() + kind.slice(1)} added`);
      setTitle('');
      input.current?.focus();
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Quick add">
        {at ? (
          <div className="sheet-title">New task · {relativeDay(at.date, today)} at {formatTime(at.time)}</div>
        ) : (
        <div className="segmented">
          {(['task', 'idea', 'goal'] as Kind[]).map((k) => (
            <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
              {k[0].toUpperCase() + k.slice(1)}
            </button>
          ))}
        </div>
        )}
        <input
          ref={input}
          className="big-input"
          placeholder={kind === 'task' ? 'What needs doing?' : kind === 'idea' ? 'Capture the idea…' : 'Name the goal'}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save(false)}
          enterKeyHint="done"
        />
        {kind === 'task' && !at && (
          <div className="segmented small">
            {([['today', 'Today'], ['tomorrow', 'Tomorrow'], ['none', 'No date']] as [When, string][]).map(([k, label]) => (
              <button key={k} className={when === k ? 'on' : ''} onClick={() => setWhen(k)}>{label}</button>
            ))}
          </div>
        )}
        <div className="row-actions">
          <button className="btn ghost" onClick={() => save(true)} disabled={!title.trim()}>Add + details</button>
          <button className="btn primary" onClick={() => save(false)} disabled={!title.trim()}>Add</button>
        </div>
      </div>
    </div>
  );
}
