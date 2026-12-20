import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useActions, useData, useToday } from '../data/store';
import { addDays, fromIso } from '../lib/dates';
import { DEFAULT_DURATION, formatTime, fromMinutes, layoutDay, timeRange, weekOf } from '../lib/calendar';
import { viewOf } from '../lib/views';
import { QuickAdd } from '../components/QuickAdd';
import { RenameSheet } from '../components/Fields';
import type { Task } from '../lib/types';

const HOUR = 60;          // px per hour
const GUTTER = 54;        // px for hour labels
const SLOT = 15;          // minutes a tap snaps to
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function Calendar() {
  const { tasks } = useData();
  const today = useToday();
  const a = useActions();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const day = params.get('d') ?? today;
  const setDay = (d: string) => setParams({ d }, { replace: true });
  const [placing, setPlacing] = useState<Task | null>(null);
  const [adding, setAdding] = useState<string | null>(null); // 'HH:MM'
  const [renaming, setRenaming] = useState<Task | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const week = weekOf(day);
  const isToday = day === today;

  // Tasks for the day: timed ones go on the grid, the rest wait in the "To place" tray.
  const { timed, untimed } = useMemo(() => {
    const onDay = tasks.filter((t) => t.do_date === day);
    const carried = isToday
      ? tasks.filter((t) => t.do_date !== day && t.status === 'open' && ['current', 'overdue'].includes(viewOf(t, today) ?? ''))
      : [];
    return {
      timed: onDay.filter((t) => t.start_time),
      untimed: [...carried, ...onDay.filter((t) => !t.start_time && t.status === 'open')],
    };
  }, [tasks, day, today, isToday]);
  const blocks = useMemo(() => layoutDay(timed), [timed]);

  const countFor = (d: string) => tasks.filter((t) => t.do_date === d && t.status !== 'dropped').length;

  // Scroll to the working part of the day: an hour before now on today, otherwise 7 AM.
  useLayoutEffect(() => {
    if (!grid.current) return;
    const now = new Date();
    const hour = isToday ? Math.max(0, now.getHours() - 1) : 7;
    const y = grid.current.getBoundingClientRect().top + window.scrollY + hour * HOUR - 68 - (head.current?.offsetHeight ?? 150);
    window.scrollTo({ top: Math.max(0, y) });
  }, [day, isToday]);

  // Keep the "now" line moving.
  const [, tick] = useState(0);
  useEffect(() => {
    if (!isToday) return;
    const id = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, [isToday]);

  const onGridClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const minutes = Math.floor(((e.clientY - rect.top) / HOUR) * 60 / SLOT) * SLOT;
    const time = fromMinutes(minutes);
    if (placing) {
      a.updateTask(placing.id, { do_date: day, start_time: time, duration_min: placing.duration_min ?? DEFAULT_DURATION });
      setPlacing(null);
    } else {
      setAdding(time);
    }
  };

  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const d = fromIso(day);

  return (
    <div>
      <h1 className="page-title">Calendar</h1>

      <div className="cal-top" ref={head}>
      <div className="week-nav">
        <button className="icon-btn" aria-label="Previous week" onClick={() => setDay(addDays(day, -7))}>‹</button>
        <div className="week-strip">
          {week.map((w) => {
            const wd = fromIso(w);
            const n = countFor(w);
            return (
              <button
                key={w}
                className={`week-day ${w === day ? 'on' : ''} ${w === today ? 'is-today' : ''}`}
                onClick={() => setDay(w)}
                aria-label={`${DAYS[wd.getDay()]} ${wd.getDate()}, ${n} tasks`}
              >
                <span className="wd-name">{DAYS[wd.getDay()].slice(0, 2)}</span>
                <span className="wd-num">{wd.getDate()}</span>
                <span className="wd-dots">{n ? '•'.repeat(Math.min(n, 3)) : ' '}</span>
              </button>
            );
          })}
        </div>
        <button className="icon-btn" aria-label="Next week" onClick={() => setDay(addDays(day, 7))}>›</button>
      </div>

      <div className="day-head">
        <strong>{DAYS[d.getDay()]} {d.getDate()} {MONTHS[d.getMonth()]}</strong>
        {!isToday && <button className="pill" onClick={() => setDay(today)}>Today</button>}
      </div>

      {untimed.length > 0 && (
        <div className="tray">
          <span className="label">To place · tap one, then tap a time</span>
          <div className="chips">
            {untimed.map((t) => (
              <span key={t.id} className={`chip tray-chip ${placing?.id === t.id ? 'on' : ''}`}>
                <button className="chip-main" onClick={() => setPlacing(placing?.id === t.id ? null : t)}>
                  {t.title}{t.do_date && t.do_date < day ? ' ↻' : ''}
                </button>
                <button className="chip-edit" aria-label={`Edit "${t.title}"`} onClick={() => setRenaming(t)}>✎</button>
              </span>
            ))}
          </div>
        </div>
      )}
      {placing && (
        <div className="placing-bar">
          <span>Tap a time for <strong>{placing.title}</strong></span>
          <button className="btn small-btn" onClick={() => setPlacing(null)}>Cancel</button>
        </div>
      )}
      </div>

      <div className={`timeline ${placing ? 'is-placing' : ''}`} ref={grid} style={{ height: 24 * HOUR }} onClick={onGridClick}>
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} className="hour-row" style={{ top: h * HOUR, height: HOUR }}>
            <span className="hour-label">{formatTime(fromMinutes(h * 60))}</span>
          </div>
        ))}
        {isToday && (
          <div className="now-line" style={{ top: (nowMin / 60) * HOUR, left: GUTTER }} aria-hidden>
            <span />
          </div>
        )}
        {blocks.map((b) => {
          const done = b.task.status === 'done';
          const height = Math.max(24, ((b.end - b.start) / 60) * HOUR - 3);
          return (
            <div
              key={b.task.id}
              className={`cal-block effort-bg-${b.task.effort} ${done ? 'is-done' : ''}`}
              style={{
                top: (b.start / 60) * HOUR + 1,
                height,
                left: `calc(${GUTTER}px + (100% - ${GUTTER + 4}px) * ${b.col / b.cols})`,
                width: `calc((100% - ${GUTTER + 4}px) / ${b.cols} - 4px)`,
              }}
              onClick={(e) => { e.stopPropagation(); navigate(`/task/${b.task.id}`); }}
            >
              <button
                className="block-check"
                aria-label={done ? 'Mark not done' : 'Mark done'}
                onClick={(e) => { e.stopPropagation(); a.toggleTaskDone(b.task); }}
              >{done ? '✓' : ''}</button>
              <div className="block-text">
                <span className="block-title">{b.task.title}</span>
                {height >= 40 && <span className="block-time">{timeRange(b.task)}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {renaming && <RenameSheet title={renaming.title} onSave={(title) => a.updateTask(renaming.id, { title })} onClose={() => setRenaming(null)} />}
      {adding && <QuickAdd onClose={() => setAdding(null)} at={{ date: day, time: adding }} />}
    </div>
  );
}
