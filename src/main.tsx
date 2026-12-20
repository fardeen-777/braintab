import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { persistOptions, queryClient } from './persist';
import { ToastProvider } from './components/Toast';
import { App } from './App';
import '@fontsource/archivo-black/latin-400.css';
import '@fontsource-variable/inter/standard.css';
import './styles.css';
import { loadShared } from './lib/share';

async function boot() {
  // Opened from the phone's Share menu: pick up what was shared and land on Journal > Saved.
  if (new URLSearchParams(location.search).has('shared')) {
    await loadShared();
    history.replaceState(null, '', import.meta.env.BASE_URL);
    location.hash = '#/journal?tab=saved';
  }
  render();
}

function render() {
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </PersistQueryClientProvider>
  </StrictMode>,
);
}
void boot();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
