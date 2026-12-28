import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { configMissing, supabase } from './lib/supabase';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Today } from './pages/Today';
import { Tasks } from './pages/Tasks';
import { TaskDetail } from './pages/TaskDetail';
import { Goals } from './pages/Goals';
import { GoalDetail } from './pages/GoalDetail';
import { IdeaDetail } from './pages/IdeaDetail';
import { Settings, Tracks } from './pages/Misc';
import { Calendar } from './pages/Calendar';
import { Journal } from './pages/Journal';
import { Progress } from './pages/Progress';

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (configMissing) {
    return <div className="login"><div className="login-card"><p className="error">Supabase keys are missing from this build.</p></div></div>;
  }
  if (session === undefined) return null; // reading the saved session from the phone takes a few ms
  if (!session) return <Login />;

  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Today />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/task/:id" element={<TaskDetail />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/goal/:id" element={<GoalDetail />} />
          <Route path="/ideas" element={<Navigate to="/goals?v=ideas" replace />} />
          <Route path="/journal" element={<Journal />} />
          <Route path="/idea/:id" element={<IdeaDetail />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/tracks" element={<Tracks />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Today />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
