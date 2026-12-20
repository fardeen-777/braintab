import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { del } from 'idb-keyval';
import { supabase } from '../lib/supabase';
import { PERSIST_KEY } from '../persist';
import { useTheme, type ThemeChoice } from '../lib/theme';
import { Segmented } from '../components/Fields';
import { useAppData } from '../data/store';
import { useJournal } from '../data/journal';
import { download, goalsCsv, ideasCsv, journalCsv, savedCsv, tasksCsv, timelineCsv } from '../lib/exportCsv';
import { useToast } from '../components/Toast';

export function Tracks() {
  return (
    <div>
      <h1 className="page-title">Tracks</h1>
      <div className="card placeholder">
        <p><strong>Habits, Skills and Hobbies</strong> arrive in Round 3, together with streaks, XP and levels.</p>
      </div>
    </div>
  );
}

export function Settings() {
  const qc = useQueryClient();
  const { choice, setTheme } = useTheme();
  const [email, setEmail] = useState('');
  const app = useAppData().data;
  const { data: journal } = useJournal();
  const toast = useToast();
  const stamp = new Date().toISOString().slice(0, 10);
  const save = (name: string, make: () => string) => {
    if (!app) { toast('Data is still loading, try again in a moment', 'error'); return; }
    download(`braintab_${name}_${stamp}.csv`, make());
  };
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    qc.clear();
    await del(PERSIST_KEY);
  };

  return (
    <div className="detail">
      <h1 className="page-title">Settings</h1>
      <div className="field">
        <span className="label">Signed in as</span>
        <span>{email || '…'}</span>
      </div>
      <div className="field">
        <span className="label">Appearance</span>
        <Segmented<ThemeChoice>
          options={[{ value: 'light', label: '☀ Light' }, { value: 'dark', label: '☾ Dark' }, { value: 'system', label: 'Auto' }]}
          value={choice}
          onChange={setTheme}
        />
        <span className="hint">Auto follows your phone's setting.</span>
      </div>
      <div className="field">
        <span className="label">New day starts at</span>
        <span>4:00 AM</span>
      </div>
      <div className="field">
        <span className="label">Export data (CSV, opens in Excel)</span>
        <button className="btn" onClick={() => app && save('timeline', () => timelineCsv(app, journal))}>⬇ Everything: timeline of what happened when</button>
        <div className="export-grid">
          <button className="btn" onClick={() => app && save('tasks', () => tasksCsv(app))}>⬇ Tasks</button>
          <button className="btn" onClick={() => app && save('goals', () => goalsCsv(app))}>⬇ Goals</button>
          <button className="btn" onClick={() => app && save('ideas', () => ideasCsv(app))}>⬇ Ideas</button>
          <button className="btn" onClick={() => save('journal', () => journalCsv(journal))}>⬇ Journal log</button>
          <button className="btn" onClick={() => save('saved', () => savedCsv(journal))}>⬇ Saved items</button>
        </div>
        <span className="hint">Includes statuses, created and done times, deadlines and notes. Tasks in the bin are included and marked.</span>
      </div>
      <button className="btn danger" onClick={signOut}>Sign out</button>
      <p className="hint">BrainTab v{__APP_VERSION__}</p>
    </div>
  );
}
