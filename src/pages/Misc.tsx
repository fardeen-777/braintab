import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { del } from 'idb-keyval';
import { supabase } from '../lib/supabase';
import { PERSIST_KEY } from '../persist';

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
  const [email, setEmail] = useState('');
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
        <span className="label">New day starts at</span>
        <span>4:00 AM</span>
      </div>
      <button className="btn danger" onClick={signOut}>Sign out</button>
      <p className="hint">BrainTab v{__APP_VERSION__}</p>
    </div>
  );
}
