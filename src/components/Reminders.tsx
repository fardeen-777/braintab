import { useEffect, useState } from 'react';
import { useToast } from './Toast';
import { currentSubscription, disablePush, enablePush, leadOf, pushSupported, setLead, testNotification } from '../lib/push';

const LEADS = [0, 5, 10, 15, 30, 60];
const label = (m: number) => (m === 0 ? 'At the start time' : m === 60 ? '1 hour before' : `${m} min before`);

/** Settings block: turn phone reminders on/off and choose how early. */
export function Reminders() {
  const toast = useToast();
  const [on, setOn] = useState<boolean | null>(null);
  const [lead, setLeadState] = useState(10);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushSupported()) { setOn(false); return; }
    void (async () => {
      const sub = await currentSubscription();
      if (!sub) { setOn(false); return; }
      setOn(true);
      const l = await leadOf(sub);
      if (l !== null) setLeadState(l);
    })();
  }, []);

  if (!pushSupported()) {
    return <div className="field"><span className="label">Reminders</span><span className="hint">This browser can't show notifications. Use Chrome and install the app (⋮ → Install app).</span></div>;
  }

  const run = async (fn: () => Promise<void>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(false);
  };

  return (
    <div className="field">
      <span className="label">Reminders</span>
      {on ? (
        <>
          <select aria-label="How early" value={lead} disabled={busy} onChange={(e) => { const m = Number(e.target.value); setLeadState(m); void run(() => setLead(m), 'Saved'); }}>
            {LEADS.map((m) => <option key={m} value={m}>{label(m)}</option>)}
          </select>
          <div className="row-actions tight">
            <button className="btn" disabled={busy} onClick={() => run(testNotification)}>Send test</button>
            <button className="btn ghost" disabled={busy} onClick={() => run(async () => { await disablePush(); setOn(false); }, 'Reminders off')}>Turn off</button>
          </div>
        </>
      ) : (
        <button className="btn primary" disabled={busy || on === null} onClick={() => run(async () => { await enablePush(lead); setOn(true); }, 'Reminders on')}>Turn on reminders</button>
      )}
      <span className="hint">You get a notification for open tasks that have a start time. Works with the app closed.</span>
    </div>
  );
}
