import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { del } from 'idb-keyval';
import { supabase } from '../lib/supabase';
import { PERSIST_KEY } from '../persist';
import { useTheme, type ThemeChoice } from '../lib/theme';
import { Segmented } from '../components/Fields';
import { useAppData } from '../data/store';
import { useJournal } from '../data/journal';
import { download, everythingCsv } from '../lib/exportCsv';
import { useToast } from '../components/Toast';
import { Reminders } from '../components/Reminders';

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
  const exportAll = () => {
    if (!app) { toast('Data is still loading, try again in a moment', 'error'); return; }
    download(`braintab_export_${stamp}_v${__APP_VERSION__}.csv`, everythingCsv(app, journal, __APP_VERSION__));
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
      <Reminders />
      <div className="field">
        <span className="label">Export</span>
        <button className="btn" onClick={exportAll}>⬇ Export everything (CSV)</button>
        <span className="hint">One file with goals, ideas, tasks, journal and saved items, including statuses and dates. Upload it to an AI assistant to continue where you left off.</span>
      </div>
      <button className="btn danger" onClick={signOut}>Sign out</button>
      <p className="hint">BrainTab v{__APP_VERSION__}</p>
    </div>
  );
}
