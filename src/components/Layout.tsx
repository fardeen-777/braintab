import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useIsFetching } from '@tanstack/react-query';
import { useAppData, useToday } from '../data/store';
import { formatDay } from '../lib/dates';
import { QuickAdd } from './QuickAdd';
import { useTheme } from '../lib/theme';

const TABS = [
  { to: '/', label: 'Today', icon: '◉' },
  { to: '/calendar', label: 'Plan', icon: '▦' },
  { to: '/tasks', label: 'Tasks', icon: '☰' },
  { to: '/goals', label: 'Goals', icon: '◎' },
  { to: '/progress', label: 'Progress', icon: '▲' },
  { to: '/journal', label: 'Journal', icon: '✎' },
];

export function Layout() {
  const [adding, setAdding] = useState(false);
  const { theme, setTheme } = useTheme();
  const today = useToday();
  const { isError, error } = useAppData();
  const syncing = useIsFetching() > 0;
  const { pathname, search } = useLocation();
  // Each screen opens at the top (the calendar then scrolls itself to the working hours).
  useEffect(() => { if (pathname !== '/calendar') window.scrollTo(0, 0); }, [pathname]);
  const isDetail = /^\/(task|goal|idea)\/|^\/settings/.test(pathname);
  const onIdeas = pathname.startsWith('/ideas') || (pathname.startsWith('/goals') && search.includes('v=ideas'));
  const defaultKind = onIdeas ? 'idea' : pathname.startsWith('/goals') ? 'goal' : 'task';

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">Brain<span>Tab</span></Link>
        <span className="topbar-date">{formatDay(today)}{syncing && <span className="sync-dot" title="Syncing" />}</span>
        <button
          className="theme-btn"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >{theme === 'dark' ? '☀' : '☾'}</button>
        <Link to="/settings" className="icon-btn" aria-label="Settings">⚙</Link>
      </header>
      {isError && <div className="banner bad">Couldn't load your data: {(error as Error).message}</div>}
      <main className="content">
        <Outlet />
      </main>
      {!isDetail && !pathname.startsWith('/journal') && !pathname.startsWith('/progress') && <button className="fab" aria-label="Quick add" onClick={() => setAdding(true)}>+</button>}
      <nav className="bottom-nav">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
            <span className="nav-icon" aria-hidden>{t.icon}</span>
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>
      {adding && <QuickAdd onClose={() => setAdding(false)} defaultKind={defaultKind} />}
    </div>
  );
}
