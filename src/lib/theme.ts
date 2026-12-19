import { useEffect, useSyncExternalStore } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'braintab-theme';
const media = () => window.matchMedia('(prefers-color-scheme: light)');

function readChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch { /* storage blocked */ }
  return 'system';
}

let current: ThemeChoice = readChoice();
const listeners = new Set<() => void>();

export function resolveTheme(choice: ThemeChoice): 'light' | 'dark' {
  if (choice === 'system') return media().matches ? 'light' : 'dark';
  return choice;
}

function apply() {
  const theme = resolveTheme(current);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f4f5f8' : '#14161c');
  listeners.forEach((l) => l());
}

export function setTheme(next: ThemeChoice) {
  current = next;
  try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
  apply();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Shared theme state: every screen sees the same choice. "system" follows the phone's setting live. */
export function useTheme() {
  const choice = useSyncExternalStore(subscribe, () => current);
  // Re-render when the phone switches light/dark while on "system".
  const systemLight = useSyncExternalStore(
    (l) => { const m = media(); m.addEventListener('change', l); return () => m.removeEventListener('change', l); },
    () => media().matches,
  );
  useEffect(() => { if (choice === 'system') apply(); }, [choice, systemLight]);
  return { choice, theme: resolveTheme(choice), setTheme };
}
