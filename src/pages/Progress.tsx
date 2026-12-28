import { useState } from 'react';
import { useData, useToday } from '../data/store';
import { TaskList } from '../components/TaskRow';
import { formatDay } from '../lib/dates';
import { assignedDay, bucketStart, outcomeOf, recentBuckets, statsFor, type Period, type Stats } from '../lib/progress';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COUNT: Record<Period, number> = { day: 7, week: 6, month: 6 };
const NOUN: Record<Period, string> = { day: 'today', week: 'this week', month: 'this month' };

function label(period: Period, start: string, today: string): string {
  if (period === 'day') return start === today ? 'Today' : formatDay(start).slice(0, 6);
  if (period === 'week') return start === bucketStart('week', today) ? 'This wk' : formatDay(start).slice(4);
  return MONTHS[Number(start.slice(5, 7)) - 1];
}

function Bar({ s }: { s: Stats }) {
  if (!s.total) return <div className="pbar empty" />;
  const pct = (n: number) => `${(n / s.total) * 100}%`;
  return (
    <div className="pbar" title={`${s.onTime} on time · ${s.late} late · ${s.missed} missed · ${s.pending} to do`}>
      <i className="p-ok" style={{ height: pct(s.onTime) }} />
      <i className="p-late" style={{ height: pct(s.late) }} />
      <i className="p-miss" style={{ height: pct(s.missed) }} />
      <i className="p-wait" style={{ height: pct(s.pending) }} />
    </div>
  );
}

export function Progress() {
  const { tasks, profile } = useData();
  const today = useToday();
  const dayStart = profile?.day_start_hour ?? 4;
  const [period, setPeriod] = useState<Period>('day');

  const cur = bucketStart(period, today);
  const s = statsFor(tasks, period, cur, today, dayStart);
  const history = recentBuckets(period, today, COUNT[period]).map((b) => ({ b, s: statsFor(tasks, period, b, today, dayStart) }));
  const slipped = tasks
    .filter((t) => {
      const a = assignedDay(t);
      const o = outcomeOf(t, today, dayStart);
      return a && bucketStart(period, a) === cur && (o === 'late' || o === 'missed');
    })
    .sort((a, b) => (assignedDay(a) ?? '').localeCompare(assignedDay(b) ?? ''));

  return (
    <div>
      <h1 className="page-title">Progress</h1>
      <div className="segmented" style={{ marginBottom: 14 }}>
        {(['day', 'week', 'month'] as Period[]).map((p) => (
          <button key={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>{p === 'day' ? 'Daily' : p === 'week' ? 'Weekly' : 'Monthly'}</button>
        ))}
      </div>

      <div className="card progress-hero">
        <div className="progress-rate">{s.rate === null ? '–' : `${s.rate}%`}</div>
        <div>
          <div className="card-title">{s.rate === null ? `Nothing due ${NOUN[period]} yet` : `done on time ${NOUN[period]}`}</div>
          <div className="card-meta">
            <span>{s.total} assigned</span>
            <span className="p-txt-ok">{s.onTime} on time</span>
            {s.late > 0 && <span className="meta-warn">{s.late} late</span>}
            {s.missed > 0 && <span className="meta-bad">{s.missed} missed</span>}
            {s.pending > 0 && <span>{s.pending} still to do</span>}
          </div>
        </div>
      </div>

      <h2 className="section-title small">Last {COUNT[period]} {period === 'day' ? 'days' : period === 'week' ? 'weeks' : 'months'}</h2>
      <div className="card progress-chart">
        {history.map(({ b, s: hs }) => (
          <div key={b} className="pcol">
            <div className="pval">{hs.rate === null ? '' : `${hs.rate}%`}</div>
            <Bar s={hs} />
            <div className="plab">{label(period, b, today)}</div>
          </div>
        ))}
      </div>
      <p className="legend"><i className="p-ok" /> on time <i className="p-late" /> late <i className="p-miss" /> missed <i className="p-wait" /> still to do</p>
      <p className="muted" style={{ fontSize: 12 }}>A task counts on the day it's assigned (its do date, or its deadline if it has none). It's on time if you finish by its deadline, or by its do date when there's no deadline.</p>

      {slipped.length > 0 && (
        <section>
          <h2 className="section-title bad">Late or missed · {slipped.length}</h2>
          <TaskList tasks={slipped} />
        </section>
      )}
    </div>
  );
}
